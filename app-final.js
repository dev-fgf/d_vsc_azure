const { app } = require('@azure/functions');

/**
 * Health check endpoint with database test
 */
app.http('health-check', {
    methods: ['GET'],
    authLevel: 'anonymous',
    route: 'health',
    handler: async (request, context) => {
        context.log('Health check requested');
        
        try {
            // Test database connection
            const mysql = require('mysql2/promise');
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
                    status: 'healthy',
                    timestamp: new Date().toISOString(),
                    version: '1.0.0',
                    message: 'GoHighLevel Azure Integration is running',
                    database: 'connected',
                    contactCount: rows[0].contact_count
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
                    error: error.message,
                    database: 'disconnected'
                })
            };
        }
    }
});

/**
 * GoHighLevel webhook endpoint with database storage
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

            // Process contact events with database storage
            if (webhookData.type === 'ContactCreate' || webhookData.type === 'ContactUpdate') {
                const contact = webhookData.contact;
                context.log('Processing contact:', contact?.id, contact?.firstName, contact?.lastName);
                
                try {
                    // Prepare contact data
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
                    
                    // Save to database
                    const mysql = require('mysql2/promise');
                    const config = {
                        host: process.env.MYSQL_HOST || 'ghl-1.mysql.database.azure.com',
                        user: process.env.MYSQL_USER || 'fgf1',
                        password: process.env.MYSQL_PASSWORD || 'Ameli@2010',
                        database: process.env.MYSQL_DATABASE || 'gohighlevel_sync',
                        port: parseInt(process.env.MYSQL_PORT) || 3306,
                        ssl: { rejectUnauthorized: false },
                        connectTimeout: 30000
                    };
                    
                    const connection = await mysql.createConnection(config);
                    
                    const query = `
                        INSERT INTO contacts (
                            id, contact_id, first_name, last_name, email, phone,
                            address1, city, state, postal_code, country,
                            company_name, website, timezone, source,
                            date_added, date_updated, tags, custom_fields,
                            sync_status, last_sync_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced', NOW())
                        ON DUPLICATE KEY UPDATE
                            contact_id = VALUES(contact_id),
                            first_name = VALUES(first_name),
                            last_name = VALUES(last_name),
                            email = VALUES(email),
                            phone = VALUES(phone),
                            address1 = VALUES(address1),
                            city = VALUES(city),
                            state = VALUES(state),
                            postal_code = VALUES(postal_code),
                            country = VALUES(country),
                            company_name = VALUES(company_name),
                            website = VALUES(website),
                            timezone = VALUES(timezone),
                            source = VALUES(source),
                            date_added = VALUES(date_added),
                            date_updated = VALUES(date_updated),
                            tags = VALUES(tags),
                            custom_fields = VALUES(custom_fields),
                            sync_status = 'synced',
                            last_sync_at = NOW()
                    `;
                    
                    const values = [
                        contactData.id,
                        contactData.contactId,
                        contactData.firstName,
                        contactData.lastName,
                        contactData.email,
                        contactData.phone,
                        contactData.address1,
                        contactData.city,
                        contactData.state,
                        contactData.postalCode,
                        contactData.country,
                        contactData.companyName,
                        contactData.website,
                        contactData.timezone,
                        contactData.source,
                        contactData.dateAdded,
                        contactData.dateUpdated,
                        contactData.tags,
                        contactData.customFields ? JSON.stringify(contactData.customFields) : null
                    ];
                    
                    const [result] = await connection.execute(query, values);
                    await connection.end();
                    
                    const action = result.affectedRows === 1 ? 'inserted' : 'updated';
                    context.log(`Contact ${action} successfully:`, contactData.id);
                    
                    return {
                        status: 200,
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            status: 'success',
                            message: `Contact webhook processed and ${action} in database`,
                            contactId: contact?.id,
                            eventType: webhookData.type,
                            action: action,
                            contactName: `${contactData.firstName || ''} ${contactData.lastName || ''}`.trim(),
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
                            contactId: contact?.id,
                            eventType: webhookData.type,
                            error: dbError.message,
                            timestamp: new Date().toISOString()
                        })
                    };
                }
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
                    message: 'Webhook received and processed',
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
 * Query contacts endpoint
 */
app.http('query-contacts', {
    methods: ['GET'],
    authLevel: 'anonymous',
    route: 'contacts',
    handler: async (request, context) => {
        context.log('Query contacts requested');
        
        try {
            const mysql = require('mysql2/promise');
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
            const [rows] = await connection.execute('SELECT * FROM active_contacts ORDER BY created_at DESC LIMIT 10');
            await connection.end();
            
            return {
                status: 200,
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    status: 'success',
                    contactCount: rows.length,
                    contacts: rows,
                    timestamp: new Date().toISOString()
                })
            };
            
        } catch (error) {
            context.log.error('Error querying contacts:', error);
            
            return {
                status: 500,
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    status: 'error',
                    message: 'Failed to query contacts',
                    error: error.message,
                    timestamp: new Date().toISOString()
                })
            };
        }
    }
});