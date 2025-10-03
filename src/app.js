const { app } = require('@azure/functions');
const { processGHLWebhook } = require('./ghl-webhook-processor');
const { validateWebhookSignature } = require('./utils/auth');

/**
 * Azure Function for processing GoHighLevel webhook events
 * Triggered by HTTP POST requests from GoHighLevel
 */
app.http('ghl-webhook', {
    methods: ['POST'],
    authLevel: 'function',
    route: 'webhook/ghl',
    handler: async (request, context) => {
        context.log('GoHighLevel webhook received');
        
        try {
            // Get request body and headers
            const body = await request.text();
            const signature = request.headers.get('x-ghl-signature');
            const timestamp = request.headers.get('x-ghl-timestamp');
            
            // Validate webhook signature for security
            const isValidSignature = await validateWebhookSignature(body, signature, timestamp);
            if (!isValidSignature) {
                context.log.error('Invalid webhook signature');
                return {
                    status: 401,
                    body: JSON.stringify({ error: 'Unauthorized - Invalid signature' })
                };
            }
            
            // Parse JSON payload
            let webhookData;
            try {
                webhookData = JSON.parse(body);
            } catch (parseError) {
                context.log.error('Invalid JSON payload:', parseError);
                return {
                    status: 400,
                    body: JSON.stringify({ error: 'Invalid JSON payload' })
                };
            }
            
            // Process the webhook data
            const result = await processGHLWebhook(webhookData, context);
            
            return {
                status: 200,
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    success: true,
                    message: 'Webhook processed successfully',
                    contactId: result.contactId,
                    operation: result.operation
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

/**
 * Health check endpoint for monitoring
 */
app.http('health-check', {
    methods: ['GET'],
    authLevel: 'anonymous',
    route: 'health',
    handler: async (request, context) => {
        return {
            status: 200,
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                status: 'healthy',
                timestamp: new Date().toISOString(),
                version: '1.0.0'
            })
        };
    }
});

/**
 * Manual sync endpoint for testing and manual operations
 */
app.http('manual-sync', {
    methods: ['POST'],
    authLevel: 'function',
    route: 'sync/manual',
    handler: async (request, context) => {
        context.log('Manual sync requested');
        
        try {
            const body = await request.json();
            const { contactId } = body;
            
            if (!contactId) {
                return {
                    status: 400,
                    body: JSON.stringify({ error: 'Contact ID is required' })
                };
            }
            
            // Process manual sync (implement this function)
            const result = await processManualSync(contactId, context);
            
            return {
                status: 200,
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    success: true,
                    message: 'Manual sync completed',
                    result
                })
            };
            
        } catch (error) {
            context.log.error('Error in manual sync:', error);
            
            return {
                status: 500,
                body: JSON.stringify({
                    success: false,
                    error: error.message
                })
            };
        }
    }
});

// Export for testing
module.exports = { app };