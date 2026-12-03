const _ = require( "lodash" );
const Joi = require( "joi" );
const transform = require( "../../../../joi_to_openapi_parameter" );
const PostsController = require( "../../../../../lib/controllers/v2/posts_controller" );
const sitePostsSchema = require( "../../../../schema/request/site_posts" );

module.exports = sendWrapper => {
  async function GET( req, res ) {
    const results = await PostsController.forSite( req );
    sendWrapper( req, res, null, results );
  }

  const parameters = [
    transform(
      Joi.number( ).integer( )
        .label( "id" )
        .meta( { in: "path" } )
        .required( )
        .description( "ID of the site. An ID that matches no site returns the default site's posts" )
    )
  ].concat(
    _.map( sitePostsSchema.$_terms.keys, child => (
      transform( child.schema.label( child.key ) )
    ) )
  );
  parameters.push(
    transform( Joi.string( ).label( "X-HTTP-Method-Override" ).meta( { in: "header" } ) )
  );

  GET.apiDoc = {
    tags: ["Sites"],
    summary: "Fetch a site's published posts",
    security: [{
      userJwtOptional: []
    }],
    parameters,
    responses: {
      200: {
        description: "An array of posts.",
        content: {
          "application/json": {
            schema: {
              $ref: "#/components/schemas/ResultsPosts"
            }
          }
        }
      },
      default: {
        $ref: "#/components/responses/Error"
      }
    }
  };

  return {
    GET
  };
};
