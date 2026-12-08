const { expect } = require( "chai" );
const jwt = require( "jsonwebtoken" );
const request = require( "supertest" );
const nock = require( "nock" );
const config = require( "../../../config" );

describe( "posts", ( ) => {
  const token = jwt.sign(
    { user_id: 1 },
    config.jwtSecret || "secret",
    { algorithm: "HS512" }
  );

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
    tag_list: ["news", "birds"],
    blog_category: { id: 3, slug: "news", label: "News" },
    link: "https://www.inaturalist.org/posts/1-some-title",
    locale: "en",
    mobile_featured_at: "2026-12-01T10:00:00.000-08:00"
  };

  const itReturnsBlogFields = ( path, railsPath, railsBody ) => {
    const get = ( app, post ) => {
      nock( "http://localhost:3000" )
        .get( railsPath )
        .query( true )
        .reply( 200, railsBody( post ) );
      return request( app ).get( `${path}?fields=all` ).set( "Authorization", token );
    };

    it( "returns the blog fields", function ( done ) {
      get( this.app, { id: 1, ...blogFields } )
        .expect( res => {
          expect( res.body.results[0] ).to.deep.include( blogFields );
        } )
        .expect( 200, done );
    } );

    it( "accepts null blog fields and a missing blog_category", function ( done ) {
      // Rails omits blog_category when a post has no category
      const nullFields = {
        cover_image: null,
        tag_list: [],
        locale: null,
        mobile_featured_at: null
      };
      get( this.app, { id: 1, ...nullFields } )
        .expect( res => {
          expect( res.body.results[0] ).to.deep.include( nullFields );
          expect( res.body.results[0] ).to.not.have.property( "blog_category" );
        } )
        .expect( 200, done );
    } );

    it( "accepts a null blog_category", function ( done ) {
      get( this.app, { id: 1, blog_category: null } )
        .expect( res => {
          expect( res.body.results[0].blog_category ).to.be.null;
        } )
        .expect( 200, done );
    } );

    it( "accepts an empty cover_image caption and attribution", function ( done ) {
      const coverImage = { ...blogFields.cover_image, caption: "", attribution: "" };
      get( this.app, { id: 1, cover_image: coverImage } )
        .expect( res => {
          expect( res.body.results[0].cover_image ).to.deep.eq( coverImage );
        } )
        .expect( 200, done );
    } );

    it( "returns no blog fields when Rails sends none", function ( done ) {
      get( this.app, { id: 1 } )
        .expect( res => {
          expect( res.body.results[0] ).to.not.have.any.keys( Object.keys( blogFields ) );
        } )
        .expect( 200, done );
    } );
  };

  describe( "for_user", ( ) => {
    it( "uses the returned X-Total-Entries header for total_results", function ( done ) {
      nock( "http://localhost:3000" )
        .get( "/posts/for_user?page=1&per_page=30" )
        .reply( 200, [{ id: 1 }], {
          "X-Total-Entries": 99
        } );
      request( this.app ).get( "/v2/posts/for_user" )
        .set( "Authorization", token )
        .expect( 200 )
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

    itReturnsBlogFields( "/v2/posts/for_user", "/posts/for_user", post => [post] );
  } );

  describe( "show", ( ) => {
    itReturnsBlogFields( "/v2/posts/1", "/posts/1", post => post );

    it( "returns a post in a results object", function ( done ) {
      nock( "http://localhost:3000" )
        .get( "/posts/1?fields=all" )
        .reply( 200, { id: 1, user: { id: 1 } } );
      request( this.app ).get( "/v2/posts/1?fields=all" )
        .expect( res => {
          expect( res.body.total_results ).to.eq( 1 );
          expect( res.body.page ).to.eq( 1 );
          expect( res.body.per_page ).to.eq( 1 );
          expect( res.body.results[0].id ).to.eq( 1 );
          expect( res.body.results[0].user.login ).to.eq( "userlogin" );
        } )
        .expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );

    it( "does not forward authorization to Rails", function ( done ) {
      nock( "http://localhost:3000", { badheaders: ["Authorization"] } )
        .get( "/posts/1" )
        .reply( 200, { id: 1 } );
      request( this.app ).get( "/v2/posts/1" )
        .set( "Authorization", token )
        .expect( 200, done );
    } );

    it( "returns 404 when Rails returns 404", function ( done ) {
      nock( "http://localhost:3000" )
        .get( "/posts/1" )
        .reply( 404, { error: "Not found" } );
      request( this.app ).get( "/v2/posts/1" )
        .expect( 404, done );
    } );

    it( "accepts an id with a slug", function ( done ) {
      nock( "http://localhost:3000" )
        .get( "/posts/1-some-title" )
        .reply( 200, { id: 1 } );
      request( this.app ).get( "/v2/posts/1-some-title" )
        .expect( res => {
          expect( res.body.results[0].id ).to.eq( 1 );
        } )
        .expect( 200, done );
    } );

    it( "returns 422 for an id that does not start with an integer", function ( done ) {
      request( this.app ).get( "/v2/posts/abc" )
        .expect( 422, done );
    } );

    it( "returns 422 for a slug with characters outside a parameterized title", function ( done ) {
      request( this.app ).get( "/v2/posts/1-some.title" )
        .expect( 422, done );
    } );
  } );
} );
