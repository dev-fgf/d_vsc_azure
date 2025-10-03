const { app } = require('@azure/functions');

/**
 * Simple health check endpoint
 */
app.http('health-check', {
    methods: ['GET'],
    authLevel: 'anonymous',
    route: 'health',
    handler: async (request, context) => {
        context.log('Health check requested');
        
        return {
            status: 200,
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                status: 'healthy',
                timestamp: new Date().toISOString(),
                version: '1.0.0',
                message: 'GoHighLevel Azure Integration is running'
            })
        };
    }
});

/**
 * Simple webhook endpoint for testing
 */
app.http('ghl-webhook', {
    methods: ['POST'],
    authLevel: 'function',
    route: 'webhook/ghl',
    handler: async (request, context) => {
        context.log('GoHighLevel webhook received');
        
        try {
            const body = await request.text();
            context.log('Webhook payload:', body);
            
            return {
                status: 200,
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    success: true,
                    message: 'Webhook received successfully',
                    timestamp: new Date().toISOString()
                })
            };
            
        } catch (error) {
            context.log.error('Error processing webhook:', error);
            
            return {
                status: 500,
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    success: false,
                    error: 'Internal server error',
                    message: error.message
                })
            };
        }
    }
});

module.exports = { app };