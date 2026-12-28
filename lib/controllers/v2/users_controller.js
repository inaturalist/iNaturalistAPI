const _ = require( "lodash" );
const moment = require( "moment" );
const squel = require( "safe-squel" );
const { users } = require( "inaturalistjs" );
const config = require( "../../../config" );
const pgClient = require( "../../pg_client" );
const esClient = require( "../../es_client" );
const ESModel = require( "../../models/es_model" );
const User = require( "../../models/user" );
const Taxon = require( "../../models/taxon" );
const InaturalistAPI = require( "../../inaturalist_api" );
const ctrlv1 = require( "../v1/users_controller" );
const ObservationsController = require( "../v1/observations_controller" );
const { httpError } = require( "../../util" );

const updateSession = async req => {
  await InaturalistAPI.iNatJSWrap( users.update_session, req );
};

const show = async req => {
  InaturalistAPI.setPerPage( req, { default: 10, max: 100 } );
  // lookup the user with the given ID parameter which may be a login string or integer ID
  const user = await User.findByLoginOrID( req.params.id );
  if ( !user || await User.profileHiddenFromViewer( user.id, req.userSession ) ) {
    throw httpError( 404, "User does not exist" );
  }
  // fetch the user record with additional columns to return
  const userDetails = await User.find( user.id, {
    fields: [
      "created_at",
      "description",
      "icon",
      "id",
      "identifications_count",
      "journal_posts_count",
      "last_active",
      "login",
      "monthly_supporter",
      "name",
      "observations_count",
      "orcid",
      "roles",
      "site",
      "spam",
      "species_count",
      "suspended",
      "updated_at",
      "uuid"
    ]
  } );
  if ( !userDetails ) {
    throw httpError( 404, "User does not exist" );
  }
  return InaturalistAPI.resultsHash( {
    total: 1,
    per_page: req.query.per_page,
    page: req.query.page,
    results: [userDetails]
  } );
};

const index = async req => {
  const { page, perPage } = InaturalistAPI.paginationData( req, { default: 10, max: 200 } );
  const filters = [esClient.termFilter( "suspended", false )];
  if ( req.query.following ) {
    const followingUser = await User.findByLoginOrID( req.query.following );
    if ( !followingUser ) {
      throw httpError( 422, `User ${req.query.following} does not exist` );
    }
    const followersQuery = squel.select( )
      .field( "friendships.user_id" )
      .from( "friendships" )
      .join( "users", null, "friendships.user_id = users.id" )
      .where( "friendships.friend_id = ?", followingUser.id )
      .where( "friendships.following = ?", true )
      .where( "users.suspended_at IS NULL" );
    const { rows: followers } = await pgClient.replica.query( followersQuery.toString( ) );
    filters.push( esClient.termFilter( "id", _.map( followers, f => f.user_id ) ) );
  }
  if ( req.query.followed_by ) {
    const followedByUser = await User.findByLoginOrID( req.query.followed_by );
    if ( !followedByUser ) {
      throw httpError( 422, `User ${req.query.followed_by} does not exist` );
    }
    const followeesQuery = squel.select( )
      .field( "friendships.friend_id" )
      .from( "friendships" )
      .join( "users", null, "friendships.friend_id = users.id" )
      .where( "friendships.user_id = ?", followedByUser.id )
      .where( "friendships.following = ?", true )
      .where( "users.suspended_at IS NULL" );
    const { rows: followees } = await pgClient.replica.query( followeesQuery.toString( ) );
    filters.push( esClient.termFilter( "id", _.map( followees, f => f.friend_id ) ) );
  }
  if ( req.query.orcid ) {
    filters.push( esClient.termFilter( "orcid", req.query.orcid ) );
  }

  const response = await esClient.search( "users", {
    body: {
      query: {
        bool: {
          filter: filters
        }
      },
      _source: { excludes: User.elasticExcludeFields },
      sort: { id: "asc" },
      from: ( perPage * page ) - perPage,
      size: perPage
    }
  } );

  return InaturalistAPI.resultsHash( {
    total: response.hits.total.value,
    per_page: perPage,
    page,
    results: _.map( response.hits.hits, h => new User( h._source ) )
  } );
};

const update = async req => {
  const user = await ctrlv1.update( req );
  // removing fields from the v1 response that do not belong in the v2 response
  delete user.login_autocomplete;
  delete user.login_exact;
  delete user.name_autocomplete;
  delete user.activity_count;
  delete user.universal_search_rank;
  delete user.icon_url;
  return user;
};

const resetPassword = async req => {
  const requestAbortController = new AbortController( );
  const requestTimeout = setTimeout( ( ) => {
    requestAbortController.abort( );
  }, 10000 );
  try {
    const response = await fetch( `${config.apiURL}/users/password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8"
      },
      body: `user[email]=${encodeURIComponent( req.body.user.email )}`,
      signal: requestAbortController.signal
    } );
    if ( !response.ok ) {
      throw httpError( 500, "Password reset failed" );
    }
  } catch ( error ) {
    throw httpError( 500, "Password reset failed" );
  } finally {
    clearTimeout( requestTimeout );
  }
};

const emailAvailable = async req => InaturalistAPI.iNatJSWrap( users.emailAvailable, req );

const taxaObserved = async req => {
  const user = await User.findByLoginOrID( req.params.id );
  if ( !user ) {
    throw httpError( 404, "User does not exist" );
  }
  req.query.user_id = user.id;
  delete req.query.user_login;

  const countQuery = {
    ...req.query,
    per_page: 0,
    no_total_hits: true
  };
  const aggregations = {
    ancestries: {
      terms: {
        field: "taxon.min_species_taxon_id",
        size: 50000,
        execution_hint: "map"
      },
      aggs: {
        min_date: {
          min: {
            field: "observed_on_details.date",
            format: "yyyy-MM-dd"
          }
        }
      }
    }
  };
  let observedTaxa = [];
  const countReq = ESModel.aggregationRequest( req, countQuery, aggregations );
  const esResponse = await ObservationsController.elasticResults( countReq );
  const responseTaxonIDs = _.map( esResponse.aggregations.ancestries.buckets, "key" );
  const knownAncestors = await Taxon.ancestorsWithin( responseTaxonIDs );

  _.each( esResponse.aggregations.ancestries.buckets, bucket => {
    const bucketTaxonID = Number( bucket.key );
    if ( knownAncestors[bucketTaxonID] ) {
      return;
    }
    observedTaxa.push( {
      taxon_id: bucketTaxonID,
      count: bucket.doc_count,
      first_observed_on: bucket.min_date?.value
    } );
  } );

  const { page, perPage, offset } = InaturalistAPI.paginationData( req, { default: 30, max: 500 } );
  const sortOrder = req.query.order === "asc" ? "asc" : "desc";
  if ( req.query.order_by === "first_observed_on" ) {
    observedTaxa = _.orderBy(
      observedTaxa, [
        obj => !obj.first_observed_on,
        "first_observed_on",
        "taxon_id"
      ], ["asc", sortOrder, "asc"]
    );
  } else {
    observedTaxa = _.orderBy(
      observedTaxa,
      ["count", "taxon_id"],
      [sortOrder, "asc"]
    );
  }
  const taxaToReturn = observedTaxa.slice( offset, offset + perPage );
  _.each( taxaToReturn, obj => {
    if ( !obj.first_observed_on ) {
      return;
    }
    obj.first_observed_on = moment.unix(
      Math.floor( obj.first_observed_on / 1000 )
    ).format( "YYYY-MM-DD" );
  } );
  await ESModel.fetchBelongsToTaxon( req, taxaToReturn );

  return {
    total_results: _.size( observedTaxa ),
    page,
    per_page: perPage,
    results: taxaToReturn
  };
};

module.exports = {
  index,
  show,
  update,
  updateSession,
  mute: ctrlv1.mute,
  unmute: ctrlv1.unmute,
  block: ctrlv1.block,
  unblock: ctrlv1.unblock,
  resetPassword,
  emailAvailable,
  taxaObserved
};
