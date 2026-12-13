const { expect } = require( "chai" );
const express = require( "express" );
const multer = require( "multer" );
const request = require( "supertest" );
const InaturalistAPI = require( "../lib/inaturalist_api" );

describe( "InaturalistAPI", ( ) => {
  it( "uses the test ENV", ( ) => {
    expect( process.env.NODE_ENV ).to.eq( "test" );
  } );

  describe( "validateMultiIDParam", ( ) => {
    it( "returns an error if ID is missing", ( ) => {
      expect( InaturalistAPI.validateMultiIDParam( { params: { } } ) )
        .to.deep.eq( { messsage: "ID missing", status: 422 } );
    } );

    it( "returns an error if ID is malformed", ( ) => {
      expect( InaturalistAPI.validateMultiIDParam( { params: { id: "string" } } ) )
        .to.deep.eq( { messsage: "invalid ID", status: 422 } );
      expect( InaturalistAPI.validateMultiIDParam( { params: { id: "1200--" } } ) )
        .to.deep.eq( { messsage: "invalid ID", status: 422 } );
      expect( InaturalistAPI.validateMultiIDParam( { params: { id: "1" } } ) )
        .to.be.null;
      expect( InaturalistAPI.validateMultiIDParam( { params: { id: "1,4,100" } } ) )
        .to.be.null;
    } );
  } );

  describe( "Multipart limits", ( ) => {
    let app;

    beforeEach( ( ) => {
      app = express( );
      app.post(
        "/upload",
        InaturalistAPI.uploadHandler( ).none( ),
        ( req, res ) => res.json( req.body )
      );
      app.use( ( err, req, res, next ) => {
        if ( !( err instanceof multer.MulterError ) ) {
          return next( err );
        }
        return res.status( 400 ).json( {
          code: err.code,
          field: err.field
        } );
      } );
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
      ["items[1001]", "LIMIT_FIELD_ARRAY_INDEX"],
      ["observation[items][1001]", "LIMIT_FIELD_ARRAY_INDEX"],
      [`items${"[key]".repeat( 11 )}`, "LIMIT_FIELD_NESTING"]
    ];

    rejectedFields.forEach( ( [field, code] ) => {
      it( `rejects multipart field ${field}`, async ( ) => {
        const response = await request( app )
          .post( "/upload" )
          .field( field, "test" )
          .expect( 400 );

        expect( response.body.code ).to.eq( code );
        expect( response.body.field ).to.eq( field );
      } );
    } );
  } );
} );
