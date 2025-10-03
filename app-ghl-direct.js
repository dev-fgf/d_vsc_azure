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
                message: 'GoHighLevel Integration with Direct GHL Import Ready'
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
 * Import contacts directly from GoHighLevel API
 */
app.http('import-from-ghl', {
    methods: ['POST'],
    authLevel: 'anonymous',
    route: 'import/from-ghl',
    handler: async (request, context) => {
        context.log('Direct GoHighLevel import requested');
        
        try {
            const body = await request.text();
            const requestData = JSON.parse(body);
            
            // Validate required parameters
            const { locationId, apiKey } = requestData;
            if (!locationId || !apiKey) {
                return {
                    status: 400,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        status: 'error',
                        message: 'Missing required parameters: locationId and apiKey',
                        example: { locationId: "your-location-id", apiKey: "your-api-key" }
                    })
                };
            }
            
            context.log(`Importing contacts from GoHighLevel location: ${locationId}`);
            
            // Fetch contacts from GoHighLevel API
            const contacts = await fetchAllContactsFromGHL(locationId, apiKey, context);
            context.log(`Fetched ${contacts.length} contacts from GoHighLevel`);
            
            // Save contacts to database
            const result = await saveContactsToDatabase(contacts, context);
            
            return {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    status: 'success',
                    message: `Successfully imported ${result.successCount} contacts from GoHighLevel`,
                    summary: {
                        totalFetched: contacts.length,
                        successCount: result.successCount,
                        errorCount: result.errorCount,
                        errors: result.errors.slice(0, 5) // Show first 5 errors only
                    }
                })
            };
            
        } catch (error) {
            context.log.error('GoHighLevel import failed:', error);
            return {
                status: 500,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    status: 'error',
                    message: 'GoHighLevel import failed',
                    error: error.message
                })
            };
        }
    }
});

/**
 * Fetch all contacts from GoHighLevel API with pagination
 */
async function fetchAllContactsFromGHL(locationId, apiKey, context) {
    const contacts = [];
    let nextPageUrl = `https://services.leadconnectorhq.com/contacts/?locationId=${locationId}&limit=100`;
    
    while (nextPageUrl) {
        context.log(`Fetching contacts from: ${nextPageUrl}`);
        
        const response = await fetch(nextPageUrl, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Version': '2021-07-28',
                'Content-Type': 'application/json'
            }
        });
        
        if (!response.ok) {
            throw new Error(`GoHighLevel API error: ${response.status} - ${response.statusText}`);
        }
        
        const data = await response.json();
        
        if (data.contacts && Array.isArray(data.contacts)) {
            contacts.push(...data.contacts);
            context.log(`Fetched ${data.contacts.length} contacts, total so far: ${contacts.length}`);
        }
        
        // Check for next page
        nextPageUrl = data.meta && data.meta.nextPageUrl ? data.meta.nextPageUrl : null;
        
        // Add small delay to avoid rate limiting
        if (nextPageUrl) {
            await new Promise(resolve => setTimeout(resolve, 100));
        }
    }
    
    return contacts;
}

/**
 * Save contacts to database
 */
async function saveContactsToDatabase(contacts, context) {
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
    
    let successCount = 0;
    let errorCount = 0;
    const errors = [];
    
    for (const contact of contacts) {
        try {
            // Map GoHighLevel contact format to our database format
            const contactData = mapGHLContactToDatabase(contact);
            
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
    
    return { successCount, errorCount, errors };
}

/**
 * Map GoHighLevel contact format to our database format
 */
function mapGHLContactToDatabase(ghlContact) {
    return {
        id: ghlContact.id,
        contactId: ghlContact.contactId || ghlContact.id,
        firstName: ghlContact.firstName || '',
        lastName: ghlContact.lastName || '',
        email: ghlContact.email || '',
        phone: ghlContact.phone || '',
        address1: ghlContact.address1 || '',
        city: ghlContact.city || '',
        state: ghlContact.state || '',
        postalCode: ghlContact.postalCode || '',
        country: ghlContact.country || '',
        companyName: ghlContact.companyName || '',
        website: ghlContact.website || '',
        timezone: ghlContact.timezone || '',
        source: ghlContact.source || 'gohighlevel',
        dateAdded: ghlContact.dateAdded || ghlContact.dateCreated || new Date().toISOString(),
        dateUpdated: ghlContact.dateUpdated || ghlContact.dateModified || new Date().toISOString(),
        tags: Array.isArray(ghlContact.tags) ? ghlContact.tags.join(',') : (ghlContact.tags || ''),
        customFields: ghlContact.customFields || ghlContact.customField || null
    };
}

/**
 * Bulk import contacts from JSON array (existing functionality)
 */
app.http('bulk-import', {
    methods: ['POST'],
    authLevel: 'anonymous',
    route: 'import/bulk',
    handler: async (request, context) => {
        context.log('Bulk import requested');
        
        try {
            const body = await request.text();
            const importData = JSON.parse(body);
            
            if (!Array.isArray(importData.contacts)) {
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
            
            const result = await saveContactsToDatabase(contacts, context);
            
            return {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    status: 'success',
                    message: `Bulk import completed: ${result.successCount} successful, ${result.errorCount} errors`,
                    summary: {
                        successCount: result.successCount,
                        errorCount: result.errorCount,
                        errors: result.errors.slice(0, 5)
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
 * GoHighLevel webhook processor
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
            
            // Process contact update/creation
            if (webhookData.type === 'ContactCreate' || webhookData.type === 'ContactUpdate') {
                const contactData = webhookData.contact || webhookData.data;
                
                if (contactData) {
                    const result = await saveContactsToDatabase([contactData], context);
                    context.log(`Contact ${webhookData.type}: ${result.successCount} successful, ${result.errorCount} errors`);
                    
                    return {
                        status: 200,
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            status: 'success',
                            message: `Contact ${webhookData.type} processed`,
                            contactId: contactData.id
                        })
                    };
                }
            }
            
            return {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    status: 'success',
                    message: 'Webhook received but no action taken',
                    type: webhookData.type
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