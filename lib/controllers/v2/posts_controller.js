const _ = require( "lodash" );
const { posts: inatjsPosts } = require( "inaturalistjs" );
const InaturalistAPI = require( "../../inaturalist_api" );
const ctrlv1 = require( "../v1/posts_controller" );
const ESModel = require( "../../models/es_model" );
const User = require( "../../models/user" );
const sitePostsSchema = require( "../../../openapi/schema/request/site_posts" );

// fields is applied to the response here, not by Rails
const SITE_POSTS_RAILS_PARAMS = _.without( _.map( sitePostsSchema.$_terms.keys, "key" ), "fields" );

const forUser = async req => {
  const posts = await ctrlv1.for_user( req, { responseHeaders: true } );
  await ESModel.fetchBelongsTo( posts, User );
  return {
    total_results: Number( posts?.headers?.["x-total-entries"] || posts.length ),
    page: req.query.page,
    per_page: req.query.per_page,
    results: posts
  };
};

const show = async req => {
  const post = await InaturalistAPI.iNatJSWrap( inatjsPosts.fetch, req );
  await ESModel.fetchBelongsTo( [post], User );
  return {
    total_results: 1,
    page: 1,
    per_page: 1,
    results: [post]
  };
};

const forSite = async req => {
  // Rails picks the posts' parent from params like login and project_id, so
  // send only the params in the request schema. Rails falls back to its
  // default site when no site has this id
  const railsReq = {
    headers: req.headers,
    connection: req.connection,
    query: {
      inat_site_id: req.params.id,
      ..._.pick( req.query, SITE_POSTS_RAILS_PARAMS )
    }
  };
  const posts = await InaturalistAPI.iNatJSWrap(
    inatjsPosts.search, railsReq, { responseHeaders: true }
  );
  await ESModel.fetchBelongsTo( posts, User );
  return {
    total_results: Number( posts?.headers?.["x-total-entries"] || posts.length ),
    page: req.query.page,
    per_page: req.query.per_page,
    results: posts
  };
};

module.exports = {
  forSite,
  forUser,
  show
};
