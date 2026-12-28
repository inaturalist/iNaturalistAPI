const _ = require( "lodash" );
const fs = require( "fs" );
const jwt = require( "jsonwebtoken" );
const nock = require( "nock" );
const request = require( "supertest" );
const { expect } = require( "chai" );
const config = require( "../../../config" );
const testHelper = require( "../../../lib/test_helper" );

const fixtures = JSON.parse( fs.readFileSync( "schema/fixtures.js" ) );

describe( "Users", ( ) => {
  describe( "show", ( ) => {
    it( "should include requested fields", function ( done ) {
      const user = _.find(
        fixtures.postgresql.users,
        u => (
          u.description
          && u.description.length > 0
          && u.last_active
          && u.site_id
        )
      );
      const site = _.find( fixtures.postgresql.sites, s => s.id === user.site_id );
      request( this.app ).post( `/v2/users/${user.id}` )
        .set( "X-HTTP-Method-Override", "GET" )
        .send( {
          fields: {
            description: true,
            site: {
              name: true
            },
            last_active: true
          }
        } )
        .expect( 200 )
        .expect( res => {
          expect( res.body.results[0].description ).to.eq( user.description );
          expect( res.body.results[0].site.name ).to.eq( site.name );
          expect( res.body.results[0].last_active ).not.to.be.undefined;
        } )
        .expect( 200, done );
    } );

    it( "fetches users by login", function ( done ) {
      const fixtureUser = fixtures.elasticsearch.users.user[0];
      request( this.app ).get( `/v2/users/${fixtureUser.login}?fields=id,login` )
        .expect( 200 )
        .expect( res => {
          const responseUser = res.body.results[0];
          expect( responseUser.id ).to.eq( fixtureUser.id );
          expect( responseUser.login ).to.eq( fixtureUser.login );
        } )
        .expect( 200, done );
    } );

    it( "never returns email or IP for user", function ( done ) {
      request( this.app ).get( "/v2/users/2023092501?fields=all" )
        .expect( res => {
          const user = res.body.results[0];
          expect( res.body.page ).to.eq( 1 );
          expect( res.body.per_page ).to.eq( 1 );
          expect( res.body.total_results ).to.eq( 1 );
          expect( res.body.results.length ).to.eq( 1 );
          expect( user.id ).to.eq( 2023092501 );
          expect( user ).to.not.have.property( "email" );
          expect( user ).to.not.have.property( "last_ip" );
        } ).expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );
  } );

  describe( "autocomplete", ( ) => {
    it( "never returns email or IP for user", function ( done ) {
      request( this.app ).get( "/v2/users/autocomplete?q=user2023092501&fields=all" )
        .expect( res => {
          const user = res.body.results[0];
          expect( res.body.page ).to.eq( 1 );
          expect( res.body.per_page ).to.eq( 1 );
          expect( res.body.total_results ).to.eq( 1 );
          expect( user.id ).to.eq( 2023092501 );
          expect( user ).to.not.have.property( "email" );
          expect( user ).to.not.have.property( "last_ip" );
        } ).expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );

    it( "does not return suspended users by default", function ( done ) {
      const suspendedUser = fixtures.elasticsearch.users.user.find( u => u.suspended );
      expect( suspendedUser ).not.to.be.undefined;
      request( this.app ).get( `/v2/users/autocomplete?q=${suspendedUser.login}` )
        .expect( res => {
          expect( res.body.results.find( u => u.id === suspendedUser.id ) ).to.be.undefined;
        } ).expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );

    it( "can return suspended users if requested", function ( done ) {
      const suspendedUser = fixtures.elasticsearch.users.user.find( u => u.suspended );
      expect( suspendedUser ).not.to.be.undefined;
      request( this.app ).get( `/v2/users/autocomplete?q=${suspendedUser.login}&include_suspended=true` )
        .expect( res => {
          expect( res.body.results.find( u => u.id === suspendedUser.id ) ).not.to.be.undefined;
        } ).expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );
  } );

  describe( "update_session", ( ) => {
    it( "should fail without auth", function ( done ) {
      request( this.app ).put( "/v2/users/update_session" )
        .expect( 401, done );
    } );

    // TODO: fix this
    // it( "should fail for suspended users", done => {
    //   const user = _.find( fixtures.postgresql.users, u => u.description === "Suspended user" );
    //   const token = jwt.sign( { user_id: user.id }, config.jwtSecret || "secret",
    //     { algorithm: "HS512" } );
    //   request( app ).put( "/v2/users/update_session" ).set( "Authorization", token )
    //     .expect( 401, done );
    // } );

    it( "should return JSON with auth", function ( done ) {
      const currentUser = fixtures.elasticsearch.users.user[0];
      const token = jwt.sign(
        { user_id: currentUser.id },
        config.jwtSecret || "secret",
        { algorithm: "HS512" }
      );
      nock( "http://localhost:3000" )
        .put( "/users/update_session" )
        .reply( 204 );
      request( this.app ).put( "/v2/users/update_session" ).set( "Authorization", token )
        .expect( 204, done );
    } );
  } );

  describe( "projects", ( ) => {
    it( "returns a 422 for unknown users", function ( done ) {
      request( this.app ).get( "/v2/users/998877/projects" )
        .expect( "Content-Type", /json/ ).expect( 422, done );
    } );

    it( "returns a 422 given a user login instead of an ID", function ( done ) {
      const user = _.find( fixtures.elasticsearch.users.user, u => u.id === 1 );
      request( this.app ).get( `/v2/users/${user.login}/projects` )
        .expect( "Content-Type", /json/ ).expect( 422, done );
    } );

    it( "returns projects given a user ID", function ( done ) {
      request( this.app ).get( "/v2/users/1/projects?fields=all" )
        .expect( res => {
          expect( res.body.page ).to.eq( 1 );
          expect( _.find( res.body.results, p => p.slug === "project-one" ) ).not.to.be.undefined;
        } ).expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );

    it( "returns projects given a page parameter", function ( done ) {
      request( this.app ).get( "/v2/users/1/projects?per_page=1&page=2&fields=all" )
        .expect( res => {
          expect( res.body.page ).to.eq( 2 );
          expect( res.body.per_page ).to.eq( 1 );
          expect( _.find( res.body.results, p => p.slug === "project-one" ) ).not.to.be.undefined;
        } ).expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );

    it( "returns page 1 given a page=0 parameter", function ( done ) {
      request( this.app ).get( "/v2/users/1/projects?per_page=1&page=0&fields=all" )
        .expect( res => {
          expect( res.body.page ).to.eq( 1 );
          expect( res.body.per_page ).to.eq( 1 );
        } ).expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );

    it( "never returns email or IP for user in project", function ( done ) {
      request( this.app ).get( "/v2/users/2023092501/projects?fields=all" )
        .expect( res => {
          expect( res.body.page ).to.eq( 1 );
          const project = _.find( res.body.results, p => p.slug === "project-2023092501" );
          expect( project ).not.to.be.undefined;
          expect( project.admins ).not.to.be.undefined;
          expect( project.admins[0] ).not.to.be.undefined;
          expect( project.admins[0].user ).not.to.be.undefined;
          expect( project.admins[0].user.email ).to.be.undefined;
          expect( project.admins[0].user.last_ip ).to.be.undefined;
          expect( project.user ).not.to.be.undefined;
          expect( project.user.email ).to.be.undefined;
          expect( project.user.last_ip ).to.be.undefined;
        } ).expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );
  } );

  describe( "index", ( ) => {
    it( "should return JSON", function ( done ) {
      request( this.app ).get( "/v2/users?fields=login" )
        .expect( 200 )
        .expect( res => {
          expect( res.body.results ).not.to.be.empty;
          expect( res.body.results[0].login ).not.to.be.undefined;
        } )
        .expect( 200, done );
    } );

    it( "should filter by following", function ( done ) {
      const firstFriendship = fixtures.postgresql.friendships[0];
      const inverseFriendships = _.filter( fixtures.postgresql.friendships, f => (
        f.friend_id === firstFriendship.friend_id
      ) );
      const followers = _.map( _.filter( inverseFriendships, f => (
        !!f.following
      ) ), "user_id" );
      expect( _.size( inverseFriendships ) ).to.be.above( _.size( followers ) );

      request( this.app ).get( `/v2/users?per_page=100&following=${firstFriendship.friend_id}` )
        .expect( 200 )
        .expect( res => {
          expect( res.body.results ).not.to.be.empty;
          expect( res.body.total_results ).to.eq( _.size( followers ) );
          expect( _.sortBy( _.map( res.body.results, "id" ) ) ).to.deep.eq(
            _.sortBy( followers )
          );
        } )
        .expect( 200, done );
    } );

    it( "should filter by followed_by", function ( done ) {
      const firstFriendship = fixtures.postgresql.friendships[0];
      const friendships = _.filter( fixtures.postgresql.friendships, f => (
        f.user_id === firstFriendship.user_id
      ) );
      const followees = _.map( _.filter( friendships, f => (
        !!f.following
      ) ), "friend_id" );
      expect( _.size( friendships ) ).to.be.above( _.size( followees ) );

      request( this.app ).get( `/v2/users?per_page=100&followed_by=${firstFriendship.user_id}` )
        .expect( 200 )
        .expect( res => {
          expect( res.body.results ).not.to.be.empty;
          expect( res.body.total_results ).to.eq( _.size( followees ) );
          expect( _.sortBy( _.map( res.body.results, "id" ) ) ).to.deep.eq(
            _.sortBy( followees )
          );
        } )
        .expect( 200, done );
    } );
    it( "should return nothing if followed_by user is not following anyone", function ( done ) {
      const followingUserIds = _.map( fixtures.postgresql.frienships, f => f.user_id );
      const loner = _.find(
        fixtures.postgresql.users,
        u => ( followingUserIds.indexOf( u.id ) < 0 )
      );
      request( this.app ).get( `/v2/users?per_page=100&followed_by=${loner.id}` )
        .expect( 200 )
        .expect( res => {
          expect( res.body.results ).to.be.empty;
        } )
        .expect( 200, done );
    } );
    it( "should return nothing if following user is not followed by anyone", function ( done ) {
      const followedUserIds = _.map( fixtures.postgresql.frienships, f => f.friend_id );
      const pariah = _.find(
        fixtures.postgresql.users,
        u => ( followedUserIds.indexOf( u.id ) < 0 )
      );
      request( this.app ).get( `/v2/users?per_page=100&following=${pariah.id}` )
        .expect( 200 )
        .expect( res => {
          expect( res.body.results ).to.be.empty;
        } )
        .expect( 200, done );
    } );
    it( "should return by searched Orcid", function ( done ) {
      request( this.app ).get( "/v2/users?orcid=0000-0001-0002-0004&fields=login" )
        .expect( 200 )
        .expect( res => {
          expect( res.body.results ).not.to.be.empty;
          expect( res.body.results[0].login ).to.eq( "a-user" );
        } )
        .expect( 200, done );
    } );
    it( "never returns email or IP for user in project", function ( done ) {
      request( this.app ).get( "/v2/users?fields=all&per_page=100" )
        .expect( res => {
          const user = _.find( res.body.results, u => u.id === 2023092501 );
          expect( user ).not.to.be.undefined;
          expect( user.id ).to.eq( 2023092501 );
          expect( user ).to.not.have.property( "email" );
          expect( user ).to.not.have.property( "last_ip" );
        } ).expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );

    it( "sorts by ID ascending by default", function ( done ) {
      const firstUser = _.sortBy( fixtures.elasticsearch.users.user, "id" )[0];
      request( this.app ).get( "/v2/users?per_page=1" )
        .expect( res => {
          expect( res.body.results[0].id ).to.eq( firstUser.id );
        } ).expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );

    it( "accepts a page parameter", function ( done ) {
      const secondUser = _.sortBy( fixtures.elasticsearch.users.user, "id" )[1];
      request( this.app ).get( "/v2/users?per_page=1&page=2" )
        .expect( res => {
          expect( res.body.results[0].id ).to.eq( secondUser.id );
        } ).expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );

    it( "never returns suspended users", function ( done ) {
      const suspendedUser = fixtures.elasticsearch.users.user.find( u => u.suspended );
      const okUser = fixtures.elasticsearch.users.user.find( u => !u.suspended );
      expect( suspendedUser ).not.to.be.undefined;
      expect( okUser ).not.to.be.undefined;
      request( this.app ).get( "/v2/users?per_page=100" )
        .expect( res => {
          expect( res.body.results ).not.to.be.empty;
          expect( res.body.results.find( u => u.id === suspendedUser.id ) ).not.to.exist;
          expect( res.body.results.find( u => u.id === okUser.id ) ).to.exist;
        } ).expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );
  } );

  describe( "update", ( ) => {
    const currentUser = fixtures.elasticsearch.users.user[0];
    const token = jwt.sign( { user_id: currentUser.id },
      config.jwtSecret || "secret",
      { algorithm: "HS512" } );

    it( "should fail without auth", function ( done ) {
      request( this.app ).put( "/v2/users/update" )
        .expect( 401, done );
    } );

    it( "should return JSON", function ( done ) {
      nock( "http://localhost:3000" )
        .put( `/users/${currentUser.login}` )
        .reply( 200, { id: currentUser.id, login: currentUser.login } );
      request( this.app )
        .put( `/v2/users/${currentUser.login}` )
        .set( "Authorization", token )
        .expect( "Content-Type", /json/ )
        .expect( 200 )
        .expect( res => {
          expect( res.body.login ).to.eq( currentUser.login );
        } )
        .expect( 200, done );
    } );
  } );

  describe( "resend_confirmation", ( ) => {
    const currentUser = fixtures.elasticsearch.users.user[0];
    const token = jwt.sign( { user_id: currentUser.id },
      config.jwtSecret || "secret",
      { algorithm: "HS512" } );

    it( "should 401 without auth", function ( done ) {
      request( this.app )
        .post( "/v2/users/resend_confirmation" )
        .expect( 401, done );
    } );
    it( "should hit the Rails equivalent and return 200", function ( done ) {
      const nockScope = nock( "http://localhost:3000" )
        .post( "/users/resend_confirmation" )
        .reply( 200 );
      request( this.app )
        .post( "/v2/users/resend_confirmation" )
        .set( "Authorization", token )
        .expect( ( ) => {
          // Raise an exception if the nocked endpoint doesn't get called
          nockScope.done( );
        } )
        .expect( 200, done );
    } );
  } );

  describe( "notification_counts", ( ) => {
    const currentUserID = fixtures.elasticsearch.update_actions.update_action[0].subscriber_ids[0];
    const token = jwt.sign( { user_id: currentUserID },
      config.jwtSecret || "secret",
      { algorithm: "HS512" } );

    it( "should 401 without auth", function ( done ) {
      request( this.app )
        .get( "/v2/users/notification_counts" )
        .expect( 401, done );
    } );

    it( "should return JSON with notification counts", function ( done ) {
      const unreadUpdatesCount = _.size(
        _.filter( fixtures.elasticsearch.update_actions.update_action, updateAction => (
          _.includes( updateAction.subscriber_ids, currentUserID )
          && !_.includes( updateAction.viewed_subscriber_ids, currentUserID )
        ) )
      );
      const unreadMessagesCount = _.size(
        _.filter( fixtures.postgresql.messages, message => (
          message.user_id === currentUserID
          && message.to_user_id === currentUserID
          && !message.read_at
        ) )
      );
      request( this.app )
        .get( "/v2/users/notification_counts" )
        .set( "Authorization", token )
        .expect( "Content-Type", /json/ )
        .expect( res => {
          expect( _.has( res.body, "updates_count" ) ).to.eq( true );
          expect( _.has( res.body, "messages_count" ) ).to.eq( true );
          expect( res.body.updates_count ).to.eq( unreadUpdatesCount );
          expect( res.body.messages_count ).to.eq( unreadMessagesCount );
        } )
        .expect( 200, done );
    } );
  } );

  describe( "reset_password", ( ) => {
    const currentUser = fixtures.elasticsearch.users.user[0];
    const userToken = jwt.sign( { user_id: currentUser.id },
      config.jwtSecret || "secret",
      { algorithm: "HS512" } );
    const applicationToken = jwt.sign(
      { application: "whatever" },
      config.jwtApplicationSecret || "application_secret",
      { algorithm: "HS512" }
    );

    it( "should 401 without auth", function ( done ) {
      request( this.app )
        .post( "/v2/users/reset_password" )
        .expect( 401, done );
    } );

    it( "should 401 with a user token", function ( done ) {
      request( this.app )
        .post( "/v2/users/reset_password" )
        .set( "Authorization", userToken )
        .expect( 401, done );
    } );

    it( "should hit the Rails equivalent and return 200", function ( done ) {
      const nockScope = nock( "http://localhost:3000" )
        .post( "/users/password" )
        .reply( 200 );
      request( this.app )
        .post( "/v2/users/reset_password" )
        .set( "Authorization", applicationToken )
        .send( {
          user: {
            email: "email@domain.com"
          }
        } )
        .expect( ( ) => {
          // Raise an exception if the nocked endpoint doesn't get called
          nockScope.done( );
        } )
        .expect( 204, done );
    } );
  } );

  describe( "recentObservationFields", ( ) => {
    it( "fails for unauthenticated requests", function ( done ) {
      request( this.app )
        .get( "/v2/users/recent_observation_fields" )
        .expect( 401, done );
    } );

    it( "returns observation fields", function ( done ) {
      const token = jwt.sign( { user_id: 1 },
        config.jwtSecret || "secret",
        { algorithm: "HS512" } );
      const fixtureObservationField = fixtures.postgresql.observation_fields[0];
      request( this.app ).get( "/v2/users/recent_observation_fields?fields=all" )
        .set( "Authorization", token )
        .expect( res => {
          expect( res.body.page ).to.eq( 1 );
          expect( res.body.per_page ).to.eq( 1 );
          expect( res.body.total_results ).to.eq( 1 );
          expect( res.body.results.length ).to.eq( 1 );
          expect( res.body.results[0].id ).to.eq( fixtureObservationField.id );
          expect( res.body.results[0].name ).to.eq( fixtureObservationField.name );
          expect( res.body.results[0].description ).to.eq( fixtureObservationField.description );
          expect( res.body.results[0].datatype ).to.eq( fixtureObservationField.datatype );
          expect( res.body.results[0].allowed_values ).to
            .eq( fixtureObservationField.allowed_values );
        } )
        .expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );
  } );

  describe( "email_available", ( ) => {
    const currentUser = fixtures.elasticsearch.users.user[0];
    const userToken = jwt.sign( { user_id: currentUser.id },
      config.jwtSecret || "secret",
      { algorithm: "HS512" } );
    const applicationToken = jwt.sign(
      { application: "whatever" },
      config.jwtApplicationSecret || "application_secret",
      { algorithm: "HS512" }
    );

    it( "should 401 without auth", function ( done ) {
      request( this.app )
        .get( "/v2/users/email_available" )
        .expect( 401, done );
    } );

    it( "should 401 with a user token", function ( done ) {
      request( this.app )
        .get( "/v2/users/email_available" )
        .set( "Authorization", userToken )
        .expect( 401, done );
    } );

    it( "should hit the Rails equivalent and return 200", function ( done ) {
      const nockScope = nock( "http://localhost:3000" )
        .get( "/users/email_available?email=email@domain.com" )
        .reply( 200, { available: true } );
      request( this.app )
        .get( "/v2/users/email_available?email=email@domain.com" )
        .set( "Authorization", applicationToken )
        .expect( ( ) => {
          // Raise an exception if the nocked endpoint doesn't get called
          nockScope.done( );
        } )
        .expect( 200 )
        .expect( res => {
          expect( res.body.available ).to.be.true;
        } )
        .expect( 200, done );
    } );
  } );

  describe( "posts", ( ) => {
    it( "returns user posts", function ( done ) {
      const posts = _.sortBy( _.filter( fixtures.postgresql.posts, p => (
        p.user_id === 1 && p.parent_type === "User"
      ) ), "published_at" ).reverse( );
      request( this.app ).get( "/v2/users/1/posts?fields=all" )
        .expect( res => {
          expect( res.body.page ).to.eq( 1 );
          expect( res.body.per_page ).to.eq( 10 );
          expect( res.body.total_results ).to.eq( posts.length );
          expect( res.body.results.length ).to.eq( posts.length );
          expect( res.body.results[0].body ).to.eq( posts[0].body );
          expect( res.body.results[0].latitude ).to.eq( posts[0].latitude );
          expect( res.body.results[0].longitude ).to.eq( posts[0].longitude );
          expect( _.sortBy( _.map( res.body.results, "id" ) ) ).to.deep
            .eq( _.sortBy( _.map( posts, "id" ) ) );
        } )
        .expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );

    it( "returns user posts by login", function ( done ) {
      const user = _.find( fixtures.postgresql.users, u => u.id === 1 );
      const posts = _.sortBy( _.filter( fixtures.postgresql.posts, p => (
        p.user_id === 1 && p.parent_type === "User"
      ) ), "published_at" ).reverse( );
      request( this.app ).get( `/v2/users/${user.login}/posts?fields=all` )
        .expect( res => {
          expect( res.body.page ).to.eq( 1 );
          expect( res.body.per_page ).to.eq( 10 );
          expect( res.body.total_results ).to.eq( posts.length );
          expect( res.body.results.length ).to.eq( posts.length );
          expect( res.body.results[0].body ).to.eq( posts[0].body );
          expect( res.body.results[0].latitude ).to.eq( posts[0].latitude );
          expect( res.body.results[0].longitude ).to.eq( posts[0].longitude );
          expect( _.sortBy( _.map( res.body.results, "id" ) ) ).to.deep
            .eq( _.sortBy( _.map( posts, "id" ) ) );
        } )
        .expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );

    it( "returns an empty response if no matching user is found", function ( done ) {
      request( this.app ).get( "/v2/users/nonsense/posts?fields=all" )
        .expect( res => {
          expect( res.body.page ).to.eq( 1 );
          expect( res.body.per_page ).to.eq( 10 );
          expect( res.body.total_results ).to.eq( 0 );
          expect( res.body.results.length ).to.eq( 0 );
        } )
        .expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );

    it( "returns an empty response if matching user has no posts", function ( done ) {
      const user = _.last( fixtures.postgresql.users );
      request( this.app ).get( `/v2/users/${user.id}/posts?fields=all` )
        .expect( res => {
          expect( res.body.page ).to.eq( 1 );
          expect( res.body.per_page ).to.eq( 10 );
          expect( res.body.total_results ).to.eq( 0 );
          expect( res.body.results.length ).to.eq( 0 );
        } )
        .expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );
  } );

  describe( "taxaObserved", ( ) => {
    it( "returns a 404 for unknown users by ID", function ( done ) {
      request( this.app ).get( "/v2/users/123123/taxa_observed" )
        .expect( "Content-Type", /json/ ).expect( 404, done );
    } );

    it( "returns a 404 for unknown users by login", function ( done ) {
      request( this.app ).get( "/v2/users/nonsense/taxa_observed" )
        .expect( "Content-Type", /json/ ).expect( 404, done );
    } );

    it( "returns taxa with a count and first_observed_on date", function ( done ) {
      request( this.app ).get( "/v2/users/2026082501/taxa_observed" )
        .expect( res => {
          expect( res.body.page ).to.eq( 1 );
          expect( res.body.per_page ).to.eq( 30 );
          expect( res.body.total_results ).to.eq( 3 );
          expect( res.body.results.length ).to.eq( 3 );
          expect( res.body.results[0].count ).to.eq( 2 );
          expect( res.body.results[0].taxon.id ).to.eq( 6 );
          expect( res.body.results[0].first_observed_on ).to.eq( "2026-08-01" );
        } )
        .expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );

    it( "orders results by count desc by default", function ( done ) {
      request( this.app ).get( "/v2/users/2026082501/taxa_observed" )
        .expect( res => {
          expect( res.body.page ).to.eq( 1 );
          expect( res.body.per_page ).to.eq( 30 );
          expect( res.body.total_results ).to.eq( 3 );
          expect( res.body.results.length ).to.eq( 3 );
          expect( res.body.results[0].count ).to.eq( 2 );
          expect( res.body.results[1].count ).to.eq( 1 );
          expect( res.body.results[1].taxon.id ).to.eq( 5 );
          expect( res.body.results[2].count ).to.eq( 1 );
          expect( res.body.results[2].taxon.id ).to.eq( 7 );
        } )
        .expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );

    it( "can order results by count asc", function ( done ) {
      request( this.app ).get( "/v2/users/2026082501/taxa_observed?order=asc" )
        .expect( res => {
          expect( res.body.page ).to.eq( 1 );
          expect( res.body.per_page ).to.eq( 30 );
          expect( res.body.total_results ).to.eq( 3 );
          expect( res.body.results.length ).to.eq( 3 );
          expect( res.body.results[0].count ).to.eq( 1 );
          expect( res.body.results[0].taxon.id ).to.eq( 5 );
          expect( res.body.results[1].count ).to.eq( 1 );
          expect( res.body.results[1].taxon.id ).to.eq( 7 );
          expect( res.body.results[2].count ).to.eq( 2 );
        } )
        .expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );

    it( "can order results by first_observed_on with nulls last", function ( done ) {
      request( this.app ).get( "/v2/users/2026082501/taxa_observed?order_by=first_observed_on" )
        .expect( res => {
          expect( res.body.page ).to.eq( 1 );
          expect( res.body.per_page ).to.eq( 30 );
          expect( res.body.total_results ).to.eq( 3 );
          expect( res.body.results.length ).to.eq( 3 );
          expect( res.body.results[0].first_observed_on ).to.eq( "2026-08-01" );
          expect( res.body.results[1].first_observed_on ).to.eq( "2026-07-01" );
          expect( res.body.results[2].first_observed_on ).to.be.null;
        } )
        .expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );

    it( "can order results by first_observed_on asc with nulls last", function ( done ) {
      request( this.app ).get( "/v2/users/2026082501/taxa_observed?order_by=first_observed_on&order=asc" )
        .expect( res => {
          expect( res.body.page ).to.eq( 1 );
          expect( res.body.per_page ).to.eq( 30 );
          expect( res.body.total_results ).to.eq( 3 );
          expect( res.body.results.length ).to.eq( 3 );
          expect( res.body.results[0].first_observed_on ).to.eq( "2026-07-01" );
          expect( res.body.results[1].first_observed_on ).to.eq( "2026-08-01" );
          expect( res.body.results[2].first_observed_on ).to.be.null;
        } )
        .expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );

    it( "can filter by any observation search parameter", function ( done ) {
      request( this.app ).get( "/v2/users/2026082501/taxa_observed?taxon_id=5" )
        .expect( res => {
          expect( res.body.page ).to.eq( 1 );
          expect( res.body.per_page ).to.eq( 30 );
          expect( res.body.total_results ).to.eq( 1 );
          expect( res.body.results.length ).to.eq( 1 );
          expect( res.body.results[0].count ).to.eq( 1 );
          expect( res.body.results[0].taxon.id ).to.eq( 5 );
          expect( res.body.results[0].first_observed_on ).to.eq( "2026-07-01" );
        } )
        .expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );
  } );

  describe( "content-hidden accounts", ( ) => {
    const hiddenUserID = 2026122801;
    const ordinaryToken = jwt.sign(
      { user_id: 2026122804 }, config.jwtSecret || "secret", { algorithm: "HS512" }
    );
    const curatorToken = jwt.sign(
      { user_id: 2026122803 }, config.jwtSecret || "secret", { algorithm: "HS512" }
    );

    before( ( ) => testHelper.setContentHidden( hiddenUserID, true ) );
    after( ( ) => testHelper.setContentHidden( hiddenUserID, false ) );

    it( "returns 404 for the account's profile to signed-out viewers", function ( done ) {
      request( this.app ).get( `/v2/users/${hiddenUserID}?fields=all` )
        .expect( 404, done );
    } );

    it( "returns 404 for the account's profile to ordinary viewers", function ( done ) {
      request( this.app ).get( `/v2/users/${hiddenUserID}?fields=all` )
        .set( "Authorization", ordinaryToken )
        .expect( 404, done );
    } );

    it( "returns the account's profile to curators", function ( done ) {
      request( this.app ).get( `/v2/users/${hiddenUserID}?fields=all` )
        .set( "Authorization", curatorToken )
        .expect( res => {
          expect( res.body.results[0].id ).to.eq( hiddenUserID );
        } )
        .expect( 200, done );
    } );
  } );
} );
