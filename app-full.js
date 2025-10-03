const { app } = require('@azure/functions');

/**
 * Health check endpoint
 */
app.http('health-check', {
    methods: ['GET'],
    authLevel: 'anonymous',
    route: 'health',
    handler: async (request, context) => {
        context.log('Health check requested');
        
        try {
            // Test database connection
            const { testDatabaseConnection } = require('./utils/database');
            const dbStatus = await testDatabaseConnection();
            
            return {
                status: 200,
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    status: 'healthy',
                    timestamp: new Date().toISOString(),
                    version: '1.0.0',
                    message: 'GoHighLevel Azure Integration is running',
                    database: dbStatus ? 'connected' : 'disconnected'
                })
            };
        } catch (error) {
            context.log.error('Health check failed:', error);
            return {
                status: 500,
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    status: 'unhealthy',
                    timestamp: new Date().toISOString(),
                    error: error.message
                })
            };
        }
    }
});

/**
 * GoHighLevel webhook endpoint
 */
app.http('ghl-webhook', {
    methods: ['POST'],
    authLevel: 'anonymous', // Changed from 'function' for easier testing
    route: 'webhook/ghl',
    handler: async (request, context) => {
        context.log('GoHighLevel webhook received');
        
        try {
            // Get request body
            const body = await request.text();
            context.log('Webhook payload received, length:', body.length);
            
            // Parse JSON payload
            let webhookData;
            try {
                webhookData = JSON.parse(body);
                context.log('Webhook event type:', webhookData.type);
            } catch (parseError) {
                context.log.error('Invalid JSON payload:', parseError);
                return {
                    status: 400,
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ 
                        error: 'Invalid JSON payload',
                        message: parseError.message 
                    })
                };
            }

            // Simple contact processing with database storage
            if (webhookData.type === 'ContactCreate' || webhookData.type === 'ContactUpdate') {
                context.log('Processing contact event:', webhookData.contact?.id);
                
                try {
                    // Transform and save contact to database
                    const { upsertContact } = require('./utils/database');
                    
                    const contactData = {
                        id: webhookData.contact?.id,
                        contactId: webhookData.contact?.contactId || webhookData.contact?.contact_id,
                        firstName: webhookData.contact?.firstName || webhookData.contact?.first_name,
                        lastName: webhookData.contact?.lastName || webhookData.contact?.last_name,
                        email: webhookData.contact?.email,
                        phone: webhookData.contact?.phone,
                        address1: webhookData.contact?.address1,
                        city: webhookData.contact?.city,
                        state: webhookData.contact?.state,
                        postalCode: webhookData.contact?.postalCode || webhookData.contact?.postal_code,
                        country: webhookData.contact?.country,
                        companyName: webhookData.contact?.companyName || webhookData.contact?.company_name,
                        website: webhookData.contact?.website,
                        timezone: webhookData.contact?.timezone,
                        source: webhookData.contact?.source,
                        dateAdded: webhookData.contact?.dateAdded || webhookData.contact?.date_added,
                        dateUpdated: webhookData.contact?.dateUpdated || webhookData.contact?.date_updated || new Date().toISOString(),
                        tags: Array.isArray(webhookData.contact?.tags) ? webhookData.contact.tags.join(',') : webhookData.contact?.tags,
                        customFields: webhookData.contact?.customFields || webhookData.contact?.custom_fields
                    };
                    
                    const result = await upsertContact(contactData);
                    context.log('Contact saved to database:', result);
                    
                    return {
                        status: 200,
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            status: 'success',
                            message: 'Contact webhook processed and saved to database',
                            contactId: webhookData.contact?.id,
                            eventType: webhookData.type,
                            action: result.action,
                            timestamp: new Date().toISOString()
                        })
                    };
                    
                } catch (dbError) {
                    context.log.error('Database error while saving contact:', dbError);
                    
                    return {
                        status: 500,
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            status: 'error',
                            message: 'Contact received but failed to save to database',
                            contactId: webhookData.contact?.id,
                            eventType: webhookData.type,
                            error: dbError.message,
                            timestamp: new Date().toISOString()
                        })
                    };
                }
            }
            
            // Handle other webhook types
            return {
                status: 200,
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    status: 'success',
                    message: 'Webhook received successfully',
                    eventType: webhookData.type,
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

/**
 * Manual sync endpoint for testing
 */
app.http('manual-sync', {
    methods: ['POST'],
    authLevel: 'anonymous',
    route: 'sync/manual',
    handler: async (request, context) => {
        context.log('Manual sync requested');
        
        try {
            const body = await request.text();
            let contactData;
            
            try {
                contactData = JSON.parse(body);
            } catch (parseError) {
                return {
                    status: 400,
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ 
                        error: 'Invalid JSON payload' 
                    })
                };
            }
            
            context.log('Manual sync for contact:', contactData.id);
            
            return {
                status: 200,
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    status: 'success',
                    message: 'Manual sync completed',
                    contactId: contactData.id,
                    timestamp: new Date().toISOString()
                })
            };
            
        } catch (error) {
            context.log.error('Manual sync error:', error);
            
            return {
                status: 500,
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    status: 'error',
                    message: 'Manual sync failed',
                    error: error.message,
                    timestamp: new Date().toISOString()
                })
            };
        }
    }
});