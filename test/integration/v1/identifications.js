const { expect } = require( "chai" );
const request = require( "supertest" );
const fs = require( "fs" );
const _ = require( "lodash" );
const jwt = require( "jsonwebtoken" );
const nock = require( "nock" );
const config = require( "../../../config" );
const testHelper = require( "../../../lib/test_helper" );

const fixtures = JSON.parse( fs.readFileSync( "schema/fixtures.js" ) );

describe( "Identifications", ( ) => {
  describe( "search", ( ) => {
    it( "should filter by is_change", function ( done ) {
      request( this.app ).get( "/v1/identifications?is_change=false&taxon_id=10002" )
        .expect( res => {
          expect( res.body.results.length ).to.eq( 0 );
        } ).expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );

    it( "should filter by d1 and d2", function ( done ) {
      const identIn2015 = 124;
      const identIn2016 = 125;
      request( this.app ).get( "/v1/identifications?d1=2015-01-01&d2=2015-12-31" )
        .expect( res => {
          const ids = res.body.results.map( i => i.id );
          expect( ids ).to.include( identIn2015 );
          expect( ids ).not.to.include( identIn2016 );
        } ).expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );

    it( "can return only ids", function ( done ) {
      request( this.app ).get( "/v1/identifications?id=102&only_id=true&per_page=1" )
        .expect( res => {
          const result = res.body.results[0];
          expect( _.keys( result ).length ).to.eq( 1 );
          expect( _.keys( result )[0] ).to.eq( "id" );
          expect( result.id ).to.eq( 102 );
        } ).expect( 200, done );
    } );

    it( "never returns email or IP for user in identification", function ( done ) {
      request( this.app ).get( "/v1/identifications?id=2023092501" )
        .expect( res => {
          const identification = res.body.results[0];
          expect( res.body.page ).to.eq( 1 );
          expect( res.body.total_results ).to.eq( 1 );
          expect( res.body.results.length ).to.eq( 1 );
          expect( identification.id ).to.eq( 2023092501 );
          expect( identification.user ).not.to.be.undefined;
          expect( identification.user.id ).to.eq( 2023092501 );
          expect( identification.user.email ).to.be.undefined;
          expect( identification.user.last_ip ).to.be.undefined;
          expect( identification.observation ).not.to.be.undefined;
          expect( identification.observation.user ).not.to.be.undefined;
          expect( identification.observation.user.id ).to.eq( 2023092501 );
          expect( identification.observation.user.email ).to.be.undefined;
          expect( identification.observation.user.last_ip ).to.be.undefined;
          expect( identification.observation.identifications ).not.to.be.undefined;
          expect( identification.observation.identifications.length ).to.eq( 1 );
          expect( identification.observation.identifications[0].user ).not.to.be.undefined;
          expect( identification.observation.identifications[0].user.id ).to.eq( 2023092501 );
          expect( identification.observation.identifications[0].user.email ).to.be.undefined;
          expect( identification.observation.identifications[0].user.last_ip ).to.be.undefined;
        } ).expect( 200, done );
    } );
  } );

  describe( "create", ( ) => {
    it( "sets `no_html` to true for all passthrough requests", function ( done ) {
      const token = jwt.sign( { user_id: 1 },
        config.jwtSecret || "secret",
        { algorithm: "HS512" } );
      nock( "http://localhost:3000" )
        .post( "/identifications", body => {
          expect( body.no_html ).to.eq( true );
          return body;
        } )
        .reply( 200, [] );
      request( this.app ).post( "/v1/identifications", {
        identification: {
          observation_id: 1
        }
      } )
        .set( "Authorization", token )
        .expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );
  } );

  describe( "details", ( ) => {
    it( "never returns email or IP for user in identification", function ( done ) {
      request( this.app ).get( "/v1/identifications/2023092501" )
        .expect( res => {
          const identification = res.body.results[0];
          expect( res.body.page ).to.eq( 1 );
          expect( res.body.total_results ).to.eq( 1 );
          expect( res.body.results.length ).to.eq( 1 );
          expect( identification.id ).to.eq( 2023092501 );
          expect( identification.user ).not.to.be.undefined;
          expect( identification.user.id ).to.eq( 2023092501 );
          expect( identification.user.email ).to.be.undefined;
          expect( identification.user.last_ip ).to.be.undefined;
          expect( identification.observation ).not.to.be.undefined;
          expect( identification.observation.user ).not.to.be.undefined;
          expect( identification.observation.user.id ).to.eq( 2023092501 );
          expect( identification.observation.user.email ).to.be.undefined;
          expect( identification.observation.user.last_ip ).to.be.undefined;
          expect( identification.observation.identifications ).not.to.be.undefined;
          expect( identification.observation.identifications.length ).to.eq( 1 );
          expect( identification.observation.identifications[0].user ).not.to.be.undefined;
          expect( identification.observation.identifications[0].user.id ).to.eq( 2023092501 );
          expect( identification.observation.identifications[0].user.email ).to.be.undefined;
          expect( identification.observation.identifications[0].user.last_ip ).to.be.undefined;
        } ).expect( 200, done );
    } );
  } );

  describe( "identifiers", ( ) => {
    it( "never returns email or IP for user in identification", function ( done ) {
      request( this.app ).get( "/v1/identifications/identifiers?id=2023092501" )
        .expect( res => {
          const identification = res.body.results[0];
          expect( res.body.page ).to.eq( 1 );
          expect( res.body.total_results ).to.eq( 1 );
          expect( res.body.results.length ).to.eq( 1 );
          expect( identification.user_id ).to.eq( 2023092501 );
          expect( identification.user ).not.to.be.undefined;
          expect( identification.user.id ).to.eq( 2023092501 );
          expect( identification.user.email ).to.be.undefined;
          expect( identification.user.last_ip ).to.be.undefined;
        } ).expect( 200, done );
    } );
  } );

  describe( "observers", ( ) => {
    it( "never returns email or IP for user in identification", function ( done ) {
      request( this.app ).get( "/v1/identifications/observers?id=2023092501" )
        .expect( res => {
          const identification = res.body.results[0];
          expect( res.body.page ).to.eq( 1 );
          expect( res.body.total_results ).to.eq( 1 );
          expect( res.body.results.length ).to.eq( 1 );
          expect( identification.user_id ).to.eq( 2023092501 );
          expect( identification.user ).not.to.be.undefined;
          expect( identification.user.id ).to.eq( 2023092501 );
          expect( identification.user.email ).to.be.undefined;
          expect( identification.user.last_ip ).to.be.undefined;
        } ).expect( 200, done );
    } );
  } );

  describe( "species_counts", ( ) => {
    it( "should have results", function ( done ) {
      request( this.app ).get( "/v1/identifications/species_counts" )
        .expect( res => {
          expect( res.body.results.length ).to.be.above( 0 );
        } ).expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );
  } );

  describe( "recent_taxa", ( ) => {
    it( "returns identifications and taxa", function ( done ) {
      request( this.app ).get( "/v1/identifications/recent_taxa" )
        .expect( res => {
          const firstResult = res.body.results[0];
          expect( firstResult.identification ).to.not.be.undefined;
          expect( firstResult.taxon ).to.not.be.undefined;
        } ).expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );
    it( "should filter by quality_grade=needs_id,research", function ( done ) {
      const identFromCasual = _.find( fixtures.elasticsearch.identifications.identification,
        i => i.observation && i.observation.quality_grade === "casual" && i.taxon && i.taxon.min_species_ancestors.length > 1 );
      const searchTaxon = identFromCasual.taxon.min_species_ancestors[0];
      request( this.app ).get( `/v1/identifications/recent_taxa?taxon_id=${searchTaxon.id}&rank=species&quality_grade=needs_id,research` )
        .expect( res => {
          expect( res.body.results.map( r => r.taxon.id ) ).not.to
            .include( identFromCasual.taxon.id );
        } ).expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );
    it( "should filter by quality_grade=casual", function ( done ) {
      const identFromCasual = _.find( fixtures.elasticsearch.identifications.identification,
        i => i.observation && i.observation.quality_grade === "casual" && i.taxon && i.taxon.min_species_ancestors.length > 1 );
      const searchTaxon = identFromCasual.taxon.min_species_ancestors[0];
      request( this.app ).get( `/v1/identifications/recent_taxa?taxon_id=${searchTaxon.id}&rank=species&quality_grade=casual` )
        .expect( res => {
          expect( res.body.results.map( r => r.taxon.id ) ).to.include( identFromCasual.taxon.id );
        } ).expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );
  } );

  describe( "similar_species", ( ) => {
    it( "requires a taxon_id", function ( done ) {
      request( this.app ).get( "/v1/identifications/similar_species" )
        .expect( "Content-Type", /json/ ).expect( 422, done );
    } );

    it( "returns json", function ( done ) {
      request( this.app ).get( "/v1/identifications/similar_species?taxon_id=5" )
        .expect( res => {
          const firstResult = res.body.results[0];
          expect( firstResult.count ).to.eq( 1 );
          expect( firstResult.taxon ).to.not.be.undefined;
        } ).expect( "Content-Type", /json/ )
        .expect( 200, done );
    } );
  } );

  describe( "content-hidden accounts", ( ) => {
    const hiddenUserID = 2026122801;
    const obsByHiddenUserID = 2026122801;
    const obsByOrdinaryUserID = 2026122802;
    const identByHiddenUserID = 2026122801;
    const identByOrdinaryUserID = 2026122802;
    const identOnObsByHiddenUserID = 2026122803;
    const ordinaryToken = jwt.sign(
      { user_id: 2026122804 }, config.jwtSecret || "secret", { algorithm: "HS512" }
    );
    const curatorToken = jwt.sign(
      { user_id: 2026122803 }, config.jwtSecret || "secret", { algorithm: "HS512" }
    );

    before( ( ) => testHelper.setContentHidden( hiddenUserID, true ) );
    after( ( ) => testHelper.setContentHidden( hiddenUserID, false ) );

    // identifications hidden by a moderator are left out of this search for
    // every viewer, and the ones by a content-hidden account are treated the same
    _.each( { ordinary: ordinaryToken, curator: curatorToken }, ( token, viewer ) => {
      it( `leaves out identifications by the account for ${viewer} viewers`, function ( done ) {
        request( this.app ).get( `/v1/identifications?observation_id=${obsByOrdinaryUserID}` )
          .set( "Authorization", token )
          .expect( res => {
            const ids = _.map( res.body.results, "id" );
            expect( ids ).to.include( identByOrdinaryUserID );
            expect( ids ).not.to.include( identByHiddenUserID );
          } )
          .expect( 200, done );
      } );
    } );

    it( "leaves out identifications of the account's observations for ordinary viewers", function ( done ) {
      request( this.app ).get( `/v1/identifications?observation_id=${obsByHiddenUserID}` )
        .set( "Authorization", ordinaryToken )
        .expect( res => {
          expect( res.body.results ).to.be.empty;
        } )
        .expect( 200, done );
    } );

    it( "keeps identifications of the account's observations for curators", function ( done ) {
      request( this.app ).get( `/v1/identifications?observation_id=${obsByHiddenUserID}` )
        .set( "Authorization", curatorToken )
        .expect( res => {
          expect( _.map( res.body.results, "id" ) ).to.eql( [identOnObsByHiddenUserID] );
        } )
        .expect( 200, done );
    } );

    it( "removes the account's content from the observation of an identification", function ( done ) {
      request( this.app ).get( `/v1/identifications?observation_id=${obsByOrdinaryUserID}` )
        .set( "Authorization", ordinaryToken )
        .expect( res => {
          const { observation } = res.body.results[0];
          expect( _.map( observation.identifications, "id" ) ).to.eql( [identByOrdinaryUserID] );
          expect( _.map( observation.comments, "user.id" ) ).to.eql( [2026122803] );
        } )
        .expect( 200, done );
    } );
  } );
} );
