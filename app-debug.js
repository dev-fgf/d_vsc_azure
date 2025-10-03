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
                database: 'schema applied, mysql2 pending'
            })
        };
    }
});

/**
 * GoHighLevel webhook endpoint with enhanced logging
 */
app.http('ghl-webhook', {
    methods: ['POST'],
    authLevel: 'anonymous',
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

            // Process contact events with detailed logging
            if (webhookData.type === 'ContactCreate' || webhookData.type === 'ContactUpdate') {
                const contact = webhookData.contact;
                context.log('=== CONTACT EVENT DETAILS ===');
                context.log('Contact ID:', contact?.id);
                context.log('Name:', contact?.firstName, contact?.lastName);
                context.log('Email:', contact?.email);
                context.log('Phone:', contact?.phone);
                context.log('Company:', contact?.companyName);
                context.log('Event Type:', webhookData.type);
                context.log('Full Contact Data:', JSON.stringify(contact, null, 2));
                
                // Prepare contact data for future database insertion
                const contactData = {
                    id: contact?.id,
                    contactId: contact?.contactId || contact?.contact_id,
                    firstName: contact?.firstName || contact?.first_name,
                    lastName: contact?.lastName || contact?.last_name,
                    email: contact?.email,
                    phone: contact?.phone,
                    address1: contact?.address1,
                    city: contact?.city,
                    state: contact?.state,
                    postalCode: contact?.postalCode || contact?.postal_code,
                    country: contact?.country,
                    companyName: contact?.companyName || contact?.company_name,
                    website: contact?.website,
                    timezone: contact?.timezone,
                    source: contact?.source,
                    dateAdded: contact?.dateAdded || contact?.date_added,
                    dateUpdated: contact?.dateUpdated || contact?.date_updated || new Date().toISOString(),
                    tags: Array.isArray(contact?.tags) ? contact.tags.join(',') : contact?.tags,
                    customFields: contact?.customFields || contact?.custom_fields
                };
                
                context.log('=== TRANSFORMED CONTACT DATA ===');
                context.log(JSON.stringify(contactData, null, 2));
                
                // For now, just log and return success
                // Database insertion will be added once mysql2 is working
                context.log('Contact ready for database insertion');
                
                return {
                    status: 200,
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        status: 'success',
                        message: 'Contact webhook processed and logged (database pending)',
                        contactId: contact?.id,
                        eventType: webhookData.type,
                        contactName: `${contact?.firstName || ''} ${contact?.lastName || ''}`.trim(),
                        timestamp: new Date().toISOString()
                    })
                };
            }
            
            // Handle other webhook types
            context.log('Non-contact webhook received:', webhookData.type);
            return {
                status: 200,
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    status: 'success',
                    message: 'Webhook received and logged',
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
 * Database test endpoint
 */
app.http('db-test', {
    methods: ['GET'],
    authLevel: 'anonymous',
    route: 'test/db',
    handler: async (request, context) => {
        context.log('Database test requested');
        
        try {
            // Test mysql2 availability
            let mysql2Available = false;
            try {
                const mysql = require('mysql2/promise');
                mysql2Available = true;
                context.log('mysql2 package is available');
                
                // Test connection
                const config = {
                    host: process.env.MYSQL_HOST || 'ghl-1.mysql.database.azure.com',
                    user: process.env.MYSQL_USER || 'fgf1',
                    password: process.env.MYSQL_PASSWORD || 'Ameli@2010',
                    database: process.env.MYSQL_DATABASE || 'gohighlevel_sync',
                    port: parseInt(process.env.MYSQL_PORT) || 3306,
                    ssl: { rejectUnauthorized: false },
                    connectTimeout: 10000
                };
                
                const connection = await mysql.createConnection(config);
                const [rows] = await connection.execute('SELECT COUNT(*) as contact_count FROM contacts');
                await connection.end();
                
                return {
                    status: 200,
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        status: 'success',
                        mysql2Available: true,
                        databaseConnected: true,
                        contactCount: rows[0].contact_count,
                        message: 'Database connection successful',
                        timestamp: new Date().toISOString()
                    })
                };
                
            } catch (mysqlError) {
                context.log.error('MySQL connection error:', mysqlError);
                return {
                    status: 200,
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        status: 'partial',
                        mysql2Available: mysql2Available,
                        databaseConnected: false,
                        error: mysqlError.message,
                        message: mysql2Available ? 'mysql2 available but connection failed' : 'mysql2 package not available',
                        timestamp: new Date().toISOString()
                    })
                };
            }
            
        } catch (error) {
            context.log.error('Database test error:', error);
            
            return {
                status: 500,
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    status: 'error',
                    mysql2Available: false,
                    databaseConnected: false,
                    error: error.message,
                    message: 'Database test failed',
                    timestamp: new Date().toISOString()
                })
            };
        }
    }
});