const Joi = require( "joi" );
const user = require( "./user" );

module.exports = Joi.object( ).keys( {
  id: Joi.number( ).integer( ).required( ),
  parent_id: Joi.number( ).integer( ),
  parent_type: Joi.string( ).valid(
    "Project", "Site", "User"
  ),
  published_at: Joi.date( ),
  title: Joi.string( ),
  body: Joi.string( ),
  created_at: Joi.date( ),
  updated_at: Joi.date( ),
  type: Joi.string( ).valid( null ),
  start_time: Joi.date( ).valid( null ),
  stop_time: Joi.date( ).valid( null ),
  place_id: Joi.number( ).integer( ).valid( null ),
  latitude: Joi.number( ).valid( null ),
  longitude: Joi.number( ).valid( null ),
  radius: Joi.number( ).valid( null ),
  distance: Joi.number( ).valid( null ),
  uuid: Joi.string( ).guid( { version: "uuidv4" } ).valid( null ),
  cover_image: Joi.object( ).keys( {
    original_url: Joi.string( ),
    large_url: Joi.string( ),
    medium_url: Joi.string( ),
    small_url: Joi.string( ),
    width: Joi.number( ).integer( ).valid( null ),
    height: Joi.number( ).integer( ).valid( null ),
    caption: Joi.string( ).valid( null ),
    attribution: Joi.string( ).valid( null ),
    alt: Joi.string( ).valid( null )
  } ).unknown( false ).valid( null ),
  tag_list: Joi.array( ).items( Joi.string( ) ),
  blog_category: Joi.object( ).keys( {
    id: Joi.number( ).integer( ).required( ),
    slug: Joi.string( ),
    label: Joi.string( )
  } ).unknown( false ).valid( null ),
  link: Joi.string( ),
  locale: Joi.string( ).valid( null ),
  mobile_featured_at: Joi.date( ).valid( null ),
  user
} ).unknown( false );
