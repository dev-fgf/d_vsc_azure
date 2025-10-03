/**
 * Simple database utility for MySQL connection
 */
const mysql = require('mysql2/promise');

/**
 * Test database connection
 * @returns {Promise<boolean>} - Connection status
 */
async function testDatabaseConnection() {
    let connection;
    try {
        const config = getDatabaseConfig();
        connection = await mysql.createConnection(config);
        
        // Test with a simple query
        const [rows] = await connection.execute('SELECT 1 as test');
        await connection.end();
        
        return rows.length > 0;
    } catch (error) {
        console.error('Database connection test failed:', error);
        if (connection) {
            try {
                await connection.end();
            } catch (closeError) {
                console.error('Error closing connection:', closeError);
            }
        }
        return false;
    }
}

/**
 * Get database configuration from environment variables
 * @returns {Object} - Database configuration
 */
function getDatabaseConfig() {
    return {
        host: process.env.MYSQL_HOST || 'ghl-1.mysql.database.azure.com',
        user: process.env.MYSQL_USER || 'fgf1',
        password: process.env.MYSQL_PASSWORD || 'Ameli@2010',
        database: process.env.MYSQL_DATABASE || 'gohighlevel_sync',
        port: parseInt(process.env.MYSQL_PORT) || 3306,
        ssl: process.env.MYSQL_SSL === 'true' ? { rejectUnauthorized: false } : false,
        connectTimeout: 60000,
        acquireTimeout: 60000,
        timeout: 60000
    };
}

/**
 * Insert or update contact in database
 * @param {Object} contactData - Contact data to upsert
 * @returns {Promise<Object>} - Result of upsert operation
 */
async function upsertContact(contactData) {
    let connection;
    try {
        const config = getDatabaseConfig();
        connection = await mysql.createConnection(config);
        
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
            contactData.contactId || null,
            contactData.firstName || null,
            contactData.lastName || null,
            contactData.email || null,
            contactData.phone || null,
            contactData.address1 || null,
            contactData.city || null,
            contactData.state || null,
            contactData.postalCode || null,
            contactData.country || null,
            contactData.companyName || null,
            contactData.website || null,
            contactData.timezone || null,
            contactData.source || null,
            contactData.dateAdded || null,
            contactData.dateUpdated || null,
            contactData.tags || null,
            contactData.customFields ? JSON.stringify(contactData.customFields) : null
        ];
        
        const [result] = await connection.execute(query, values);
        await connection.end();
        
        return { 
            success: true, 
            insertId: result.insertId, 
            affectedRows: result.affectedRows,
            action: result.affectedRows === 1 ? 'inserted' : 'updated'
        };
        
    } catch (error) {
        console.error('Error upserting contact:', error);
        if (connection) {
            try {
                await connection.end();
            } catch (closeError) {
                console.error('Error closing connection:', closeError);
            }
        }
        throw error;
    }
}

module.exports = {
    testDatabaseConnection,
    getDatabaseConfig,
    upsertContact
};