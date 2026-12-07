const Joi = require( "joi" );

module.exports = Joi.object( ).keys( {
  fields: Joi.any( ),
  mobile_featured: Joi.boolean( ).description( "Only posts featured in the mobile app, newest featured first" ),
  page: Joi.number( ).integer( ).min( 1 ).default( 1 ),
  per_page: Joi.number( ).integer( ).min( 1 ).max( 200 )
    .default( 30 )
} );
