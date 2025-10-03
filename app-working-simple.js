const { app } = require('@azure/functions');

/**
 * Health check endpoint
 */
app.http('health-check', {
    methods: ['GET'],
    authLevel: 'anonymous',
    route: 'health',
    handler: async (request, context) => {
        return {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                status: 'healthy',
                timestamp: new Date().toISOString(),
                message: 'GoHighLevel Integration - Working Version'
            })
        };
    }
});

/**
 * Database connection test
 */
app.http('db-connect-test', {
    methods: ['GET'],
    authLevel: 'anonymous',
    route: 'test/db-connect',
    handler: async (request, context) => {
        try {
            const mysql = require('mysql2/promise');
            const config = {
                host: process.env.MYSQL_HOST || 'ghl-1.mysql.database.azure.com',
                user: process.env.MYSQL_USER || 'fgf1',
                password: process.env.MYSQL_PASSWORD || 'Ameli@2010',
                database: process.env.MYSQL_DATABASE || 'gohighlevel_sync',
                port: parseInt(process.env.MYSQL_PORT) || 3306,
                ssl: { rejectUnauthorized: false },
                connectTimeout: 15000
            };
            
            const connection = await mysql.createConnection(config);
            const [rows] = await connection.execute('SELECT COUNT(*) as count FROM contacts');
            await connection.end();
            
            return {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    status: 'success',
                    message: 'Database connection successful',
                    contactCount: rows[0].count
                })
            };
        } catch (error) {
            context.log.error('Database connection failed:', error);
            return {
                status: 500,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    status: 'error',
                    message: 'Database connection failed',
                    error: error.message
                })
            };
        }
    }
});

/**
 * Simple bulk import contacts from JSON array
 */
app.http('bulk-import', {
    methods: ['POST'],
    authLevel: 'anonymous',
    route: 'import/bulk',
    handler: async (request, context) => {
        context.log('Bulk import requested');
        
        try {
            const body = await request.text();
            context.log('Received body length:', body.length);
            
            const importData = JSON.parse(body);
            context.log('Parsed JSON successfully');
            
            if (!Array.isArray(importData.contacts)) {
                context.log('Invalid format - not an array');
                return {
                    status: 400,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        status: 'error',
                        message: 'Expected JSON object with "contacts" array',
                        example: { contacts: [{ id: "...", firstName: "...", email: "..." }] }
                    })
                };
            }
            
            const contacts = importData.contacts;
            context.log(`Processing ${contacts.length} contacts for bulk import`);
            
            // Database connection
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
            
            context.log('Connecting to database...');
            const connection = await mysql.createConnection(config);
            context.log('Database connected');
            
            let successCount = 0;
            let errorCount = 0;
            const errors = [];
            
            for (const contact of contacts) {
                try {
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
                        contact.id || '',
                        contact.contactId || contact.id || '',
                        contact.firstName || '',
                        contact.lastName || '',
                        contact.email || '',
                        contact.phone || '',
                        contact.address1 || '',
                        contact.city || '',
                        contact.state || '',
                        contact.postalCode || '',
                        contact.country || '',
                        contact.companyName || '',
                        contact.website || '',
                        contact.timezone || '',
                        contact.source || 'import',
                        contact.dateAdded || new Date().toISOString(),
                        contact.dateUpdated || new Date().toISOString(),
                        contact.tags || '',
                        contact.customFields ? JSON.stringify(contact.customFields) : null
                    ];
                    
                    await connection.execute(query, values);
                    successCount++;
                    
                } catch (error) {
                    errorCount++;
                    const errorMsg = `Contact ${contact.id || 'unknown'}: ${error.message}`;
                    errors.push(errorMsg);
                    context.log.error(errorMsg);
                }
            }
            
            await connection.end();
            context.log(`Import completed: ${successCount} success, ${errorCount} errors`);
            
            return {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    status: 'success',
                    message: `Bulk import completed: ${successCount} successful, ${errorCount} errors`,
                    summary: {
                        successCount: successCount,
                        errorCount: errorCount,
                        errors: errors.slice(0, 5)
                    }
                })
            };
            
        } catch (error) {
            context.log.error('Bulk import failed:', error);
            return {
                status: 500,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    status: 'error',
                    message: 'Bulk import failed',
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
    authLevel: 'anonymous',
    route: 'webhook/ghl',
    handler: async (request, context) => {
        context.log('GoHighLevel webhook received');
        
        try {
            const body = await request.text();
            const webhookData = JSON.parse(body);
            
            context.log('Webhook data:', JSON.stringify(webhookData, null, 2));
            
            return {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    status: 'success',
                    message: 'Webhook received',
                    received: new Date().toISOString()
                })
            };
            
        } catch (error) {
            context.log.error('Webhook processing failed:', error);
            return {
                status: 500,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    status: 'error',
                    message: 'Webhook processing failed',
                    error: error.message
                })
            };
        }
    }
});

/**
 * Query contacts from database
 */
app.http('query-contacts', {
    methods: ['GET'],
    authLevel: 'anonymous',
    route: 'contacts',
    handler: async (request, context) => {
        try {
            const url = new URL(request.url);
            const limit = parseInt(url.searchParams.get('limit')) || 50;
            const offset = parseInt(url.searchParams.get('offset')) || 0;
            
            const mysql = require('mysql2/promise');
            const config = {
                host: process.env.MYSQL_HOST || 'ghl-1.mysql.database.azure.com',
                user: process.env.MYSQL_USER || 'fgf1',
                password: process.env.MYSQL_PASSWORD || 'Ameli@2010',
                database: process.env.MYSQL_DATABASE || 'gohighlevel_sync',
                port: parseInt(process.env.MYSQL_PORT) || 3306,
                ssl: { rejectUnauthorized: false },
                connectTimeout: 15000
            };
            
            const connection = await mysql.createConnection(config);
            
            const [rows] = await connection.execute(
                'SELECT * FROM contacts ORDER BY last_sync_at DESC LIMIT ? OFFSET ?',
                [limit, offset]
            );
            
            const [countRows] = await connection.execute('SELECT COUNT(*) as total FROM contacts');
            await connection.end();
            
            return {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    status: 'success',
                    total: countRows[0].total,
                    limit,
                    offset,
                    contacts: rows
                })
            };
            
        } catch (error) {
            context.log.error('Query contacts failed:', error);
            return {
                status: 500,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    status: 'error',
                    message: 'Query contacts failed',
                    error: error.message
                })
            };
        }
    }
});