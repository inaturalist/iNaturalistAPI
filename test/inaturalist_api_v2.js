const { expect } = require( "chai" );
const express = require( "express" );
const request = require( "supertest" );
const InaturalistAPIV2 = require( "../lib/inaturalist_api_v2" );

describe( "InaturalistAPI", ( ) => {
  describe( "targetFieldInSource", ( ) => {
    it( "throws an error if target is not a string", ( ) => {
      expect( ( ) => InaturalistAPIV2.targetFieldInSource( null, { } ) )
        .to.throw( Error );
    } );

    it( "throws an error if source is not an object", ( ) => {
      expect( ( ) => InaturalistAPIV2.targetFieldInSource( "test", null ) )
        .to.throw( Error );
    } );

    it( "does not throw an error if target is a string and source is an object", ( ) => {
      expect( ( ) => InaturalistAPIV2.targetFieldInSource( "test", { } ) )
        .not.to.throw( Error );
    } );

    it( "returns false if the target is not found", ( ) => {
      expect( InaturalistAPIV2.targetFieldInSource( "one", { } ) )
        .to.be.false;
    } );

    it( "returns false if a composite target is not found", ( ) => {
      expect( InaturalistAPIV2.targetFieldInSource( "one.two", { } ) )
        .to.be.false;
    } );

    it( "returns false if part of a composite target is not found", ( ) => {
      expect( InaturalistAPIV2.targetFieldInSource( "one.two", { one: { three: "all" } } ) )
        .to.be.false;
    } );

    it( "returns 'all' if all fields are in the source", ( ) => {
      expect( InaturalistAPIV2.targetFieldInSource( "one.two", { all: true } ) )
        .to.eq( "all" );
    } );

    it( "returns 'all' if a high level target is set to 'all'", ( ) => {
      expect( InaturalistAPIV2.targetFieldInSource( "one.two", { one: "all" } ) )
        .to.eq( "all" );
    } );

    it( "returns the target fields if found", ( ) => {
      expect( InaturalistAPIV2.targetFieldInSource( "one.two", { one: { two: { three: "all" } } } ) )
        .to.deep.eq( { three: "all" } );
    } );
  } );

  describe( "Multipart limits", ( ) => {
    let app;

    beforeEach( ( ) => {
      app = express( );
      app.post(
        "/upload",
        ( req, res, next ) => {
          req.operationDoc = {
            requestBody: {
              content: {
                "multipart/form-data": {
                  schema: {
                    type: "object",
                    properties: { }
                  }
                }
              }
            }
          };
          next( );
        },
        InaturalistAPIV2.multipartMiddleware,
        ( req, res ) => res.json( req.body )
      );
      app.use( InaturalistAPIV2.errorMiddleware );
    } );

    const acceptedFields = [
      "observation[description]",
      "items[999]",
      "items[1000]",
      "items[1001abc]",
      `items${"[key]".repeat( 9 )}`,
      `items${"[key]".repeat( 10 )}`
    ];

    acceptedFields.forEach( field => {
      it( `accepts multipart field ${field}`, async ( ) => {
        await request( app )
          .post( "/upload" )
          .field( field, "test" )
          .expect( 200 );
      } );
    } );

    it( "accepts unindexed array fields", async ( ) => {
      await request( app )
        .post( "/upload" )
        .field( "items[]", "one" )
        .field( "items[]", "two" )
        .expect( 200 );
    } );

    const rejectedFields = [
      ["items[1001]", /array index/i],
      ["observation[items][1001]", /array index/i],
      [`items${"[key]".repeat( 11 )}`, /nesting/i]
    ];

    rejectedFields.forEach( ( [field, messagePattern] ) => {
      it( `rejects multipart field ${field}`, async ( ) => {
        const response = await request( app )
          .post( "/upload" )
          .field( field, "test" )
          .expect( 422 );

        expect( response.body.errors[0].message ).to.match( messagePattern );
      } );
    } );
  } );
} );
