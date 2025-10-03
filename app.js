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
app.http('webhook-simple', {
    methods: ['POST'],
    authLevel: 'anonymous',
    route: 'webhook/ghl',
    handler: async (request, context) => {
        context.log('Webhook received');
        
        try {
            const body = await request.text();
            context.log('Webhook payload:', body);
            
            return {
                status: 200,
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    status: 'success',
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
                    status: 'error',
                    message: 'Failed to process webhook',
                    error: error.message,
                    timestamp: new Date().toISOString()
                })
            };
        }
    }
});