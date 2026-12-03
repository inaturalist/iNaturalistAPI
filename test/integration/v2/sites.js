const { expect } = require( "chai" );
const jwt = require( "jsonwebtoken" );
const request = require( "supertest" );
const nock = require( "nock" );
const config = require( "../../../config" );

describe( "Sites", ( ) => {
  describe( "index", ( ) => {
    it( "should return JSON", function ( done ) {
      request( this.app ).get( "/v2/sites?fields=all" )
        .expect( 200 )
        .expect( response => {
          expect( response.body.results.length ).to.be.above( 0 );
          const site = response.body.results[0];
          const attrs = [
            "id",
            "name",
            "url",
            "place_id",
            "locale",
            "site_name_short",
            "icon_url"
          ];
          for ( let i = attrs.length - 1; i >= 0; i -= 1 ) {
            expect( site[attrs[i]] ).to.not.be.undefined;
          }
        } )
        .expect( 200, done );
    } );
  } );

  describe( "posts", ( ) => {
    const railsQuery = {
      inat_site_id: "1",
      page: "1",
      per_page: "30"
    };
    const blogFields = {
      cover_image: {
        original_url: "https://static.inaturalist.org/post_images/1/original.jpg",
        large_url: "https://static.inaturalist.org/post_images/1/large.jpg",
        medium_url: "https://static.inaturalist.org/post_images/1/medium.jpg",
        small_url: "https://static.inaturalist.org/post_images/1/small.jpg",
        width: 2048,
        height: 1365,
        caption: "A caption",
        attribution: "(c) Someone",
        alt: "Alt text"
      },
      tags: ["news", "birds"],
      category: { id: 3, slug: "news", label: "News" },
      link: "https://www.inaturalist.org/posts/1-some-title",
      locale: "en",
      mobile_featured_at: "2026-12-01T10:00:00.000-08:00"
    };

    it( "asks Rails for the site's posts and uses X-Total-Entries for total_results", function ( done ) {
      nock( "http://localhost:3000" )
        .get( "/posts" )
        .query( railsQuery )
        .reply( 200, [{ id: 1 }], { "X-Total-Entries": 99 } );
      request( this.app ).get( "/v2/sites/1/posts" )
        .expect( res => {
          expect( res.body.total_results ).to.eq( 99 );
          expect( res.body.page ).to.eq( 1 );
          expect( res.body.per_page ).to.eq( 30 );
          expect( res.body.results.length ).to.eq( 1 );
          expect( res.body.results[0].id ).to.eq( 1 );
        } )
        .expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );

    it( "passes mobile_featured, page and per_page to Rails", function ( done ) {
      nock( "http://localhost:3000" )
        .get( "/posts" )
        .query( {
          inat_site_id: "2",
          mobile_featured: "true",
          page: "3",
          per_page: "5"
        } )
        .reply( 200, [{ id: 1 }], { "X-Total-Entries": 11 } );
      request( this.app ).get( "/v2/sites/2/posts?mobile_featured=true&page=3&per_page=5" )
        .expect( res => {
          expect( res.body.total_results ).to.eq( 11 );
          expect( res.body.page ).to.eq( 3 );
          expect( res.body.per_page ).to.eq( 5 );
        } )
        .expect( 200, done );
    } );

    it( "passes newer_than and older_than to Rails", function ( done ) {
      nock( "http://localhost:3000" )
        .get( "/posts" )
        .query( { ...railsQuery, newer_than: "5", older_than: "9" } )
        .reply( 200, [{ id: 7 }] );
      request( this.app ).get( "/v2/sites/1/posts?newer_than=5&older_than=9" )
        .expect( res => {
          expect( res.body.results[0].id ).to.eq( 7 );
        } )
        .expect( 200, done );
    } );

    it( "does not pass other params to Rails", function ( done ) {
      nock( "http://localhost:3000" )
        .get( "/posts" )
        .query( railsQuery )
        .reply( 200, [{ id: 1 }] );
      request( this.app ).get( "/v2/sites/1/posts?login=userlogin&project_id=1&fields=all" )
        .expect( 200, done );
    } );

    it( "does not forward authorization to Rails", function ( done ) {
      const token = jwt.sign(
        { user_id: 1 },
        config.jwtSecret || "secret",
        { algorithm: "HS512" }
      );
      nock( "http://localhost:3000", { badheaders: ["Authorization"] } )
        .get( "/posts" )
        .query( railsQuery )
        .reply( 200, [{ id: 1 }] );
      request( this.app ).get( "/v2/sites/1/posts" )
        .set( "Authorization", token )
        .expect( 200, done );
    } );

    it( "returns the blog fields and the post's user", function ( done ) {
      nock( "http://localhost:3000" )
        .get( "/posts" )
        .query( railsQuery )
        .reply( 200, [{ id: 1, user_id: 1, ...blogFields }] );
      request( this.app ).get( "/v2/sites/1/posts?fields=all" )
        .expect( res => {
          expect( res.body.results[0] ).to.deep.include( blogFields );
          expect( res.body.results[0].user.login ).to.eq( "userlogin" );
        } )
        .expect( 200, done );
    } );

    it( "returns no blog fields when Rails sends none", function ( done ) {
      nock( "http://localhost:3000" )
        .get( "/posts" )
        .query( railsQuery )
        .reply( 200, [{ id: 1 }] );
      request( this.app ).get( "/v2/sites/1/posts?fields=all" )
        .expect( res => {
          expect( res.body.results[0] ).to.not.have.any.keys( Object.keys( blogFields ) );
        } )
        .expect( 200, done );
    } );

    it( "leaves a site that does not exist to Rails, which falls back to its default site", function ( done ) {
      nock( "http://localhost:3000" )
        .get( "/posts" )
        .query( { ...railsQuery, inat_site_id: "999" } )
        .reply( 200, [{ id: 1 }] );
      request( this.app ).get( "/v2/sites/999/posts" )
        .expect( res => {
          expect( res.body.results[0].id ).to.eq( 1 );
        } )
        .expect( 200, done );
    } );

    it( "returns 422 for an id that is not an integer", function ( done ) {
      request( this.app ).get( "/v2/sites/abc/posts" )
        .expect( 422, done );
    } );

    it( "returns 422 for a newer_than that is not an integer", function ( done ) {
      request( this.app ).get( "/v2/sites/1/posts?newer_than=abc" )
        .expect( 422, done );
    } );

    it( "returns 422 for a per_page over 200", function ( done ) {
      request( this.app ).get( "/v2/sites/1/posts?per_page=201" )
        .expect( 422, done );
    } );
  } );
} );
