const mysql = require('mysql2/promise');
const { validateContactData } = require('./utils/validation');
const { getDatabaseConnection } = require('./utils/database');

/**
 * Process GoHighLevel webhook events and sync to Azure MySQL
 * @param {Object} webhookData - The webhook payload from GoHighLevel
 * @param {Object} context - Azure Functions context for logging
 * @returns {Promise<Object>} - Processing result
 */
async function processGHLWebhook(webhookData, context) {
    context.log('Processing GHL webhook:', JSON.stringify(webhookData, null, 2));
    
    try {
        // Extract event type and contact data
        const { type, contact } = webhookData;
        
        if (!contact || !contact.id) {
            throw new Error('Invalid webhook data: missing contact information');
        }
        
        // Validate contact data structure
        const validationResult = validateContactData(contact);
        if (!validationResult.isValid) {
            throw new Error(`Invalid contact data: ${validationResult.errors.join(', ')}`);
        }
        
        // Determine operation based on event type
        let operation;
        switch (type) {
            case 'ContactCreate':
            case 'contact.created':
                operation = 'insert';
                break;
            case 'ContactUpdate':
            case 'contact.updated':
                operation = 'upsert';
                break;
            case 'ContactDelete':
            case 'contact.deleted':
                operation = 'delete';
                break;
            default:
                context.log.warn(`Unknown event type: ${type}, treating as upsert`);
                operation = 'upsert';
        }
        
        // Process the contact based on operation
        let result;
        switch (operation) {
            case 'insert':
                result = await insertContact(contact, context);
                break;
            case 'upsert':
                result = await upsertContact(contact, context);
                break;
            case 'delete':
                result = await deleteContact(contact.id, context);
                break;
        }
        
        context.log(`Successfully processed ${operation} for contact ${contact.id}`);
        
        return {
            contactId: contact.id,
            operation,
            result
        };
        
    } catch (error) {
        context.log.error('Error processing GHL webhook:', error);
        throw error;
    }
}

/**
 * Insert new contact into MySQL database
 * @param {Object} contact - Contact data from GoHighLevel
 * @param {Object} context - Azure Functions context
 * @returns {Promise<Object>} - Insert result
 */
async function insertContact(contact, context) {
    const connection = await getDatabaseConnection();
    
    try {
        const contactData = transformContactData(contact);
        
        const query = `
            INSERT INTO contacts (
                id, contact_id, first_name, last_name, email, phone,
                address1, city, state, postal_code, country,
                company_name, website, timezone, source,
                date_added, date_updated, tags, custom_fields,
                sync_status, last_sync_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced', NOW())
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
            contactData.customFields
        ];
        
        const [result] = await connection.execute(query, values);
        
        context.log(`Contact inserted successfully: ${contact.id}`);
        return { insertId: result.insertId, affectedRows: result.affectedRows };
        
    } catch (error) {
        context.log.error('Error inserting contact:', error);
        
        // Update sync status to error
        await updateSyncStatus(contact.id, 'error', error.message, context);
        throw error;
    } finally {
        await connection.end();
    }
}

/**
 * Insert or update contact (upsert operation)
 * @param {Object} contact - Contact data from GoHighLevel
 * @param {Object} context - Azure Functions context
 * @returns {Promise<Object>} - Upsert result
 */
async function upsertContact(contact, context) {
    const connection = await getDatabaseConnection();
    
    try {
        const contactData = transformContactData(contact);
        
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
            contactData.customFields
        ];
        
        const [result] = await connection.execute(query, values);
        
        context.log(`Contact upserted successfully: ${contact.id}`);
        return { affectedRows: result.affectedRows, isInsert: result.affectedRows === 1 };
        
    } catch (error) {
        context.log.error('Error upserting contact:', error);
        
        // Update sync status to error
        await updateSyncStatus(contact.id, 'error', error.message, context);
        throw error;
    } finally {
        await connection.end();
    }
}

/**
 * Delete contact from MySQL database
 * @param {string} contactId - Contact ID to delete
 * @param {Object} context - Azure Functions context
 * @returns {Promise<Object>} - Delete result
 */
async function deleteContact(contactId, context) {
    const connection = await getDatabaseConnection();
    
    try {
        const query = 'DELETE FROM contacts WHERE id = ?';
        const [result] = await connection.execute(query, [contactId]);
        
        context.log(`Contact deleted successfully: ${contactId}`);
        return { affectedRows: result.affectedRows };
        
    } catch (error) {
        context.log.error('Error deleting contact:', error);
        throw error;
    } finally {
        await connection.end();
    }
}

/**
 * Update sync status for a contact
 * @param {string} contactId - Contact ID
 * @param {string} status - Sync status (pending, synced, error)
 * @param {string} errorMessage - Error message if status is error
 * @param {Object} context - Azure Functions context
 */
async function updateSyncStatus(contactId, status, errorMessage = null, context) {
    const connection = await getDatabaseConnection();
    
    try {
        const query = `
            UPDATE contacts 
            SET sync_status = ?, sync_error = ?, last_sync_at = NOW()
            WHERE id = ?
        `;
        
        await connection.execute(query, [status, errorMessage, contactId]);
        
    } catch (error) {
        context.log.error('Error updating sync status:', error);
    } finally {
        await connection.end();
    }
}

/**
 * Transform GoHighLevel contact data to database format
 * @param {Object} contact - Raw contact data from GoHighLevel
 * @returns {Object} - Transformed contact data
 */
function transformContactData(contact) {
    return {
        id: contact.id,
        contactId: contact.contactId || null,
        firstName: contact.firstName || null,
        lastName: contact.lastName || null,
        email: contact.email || null,
        phone: contact.phone || null,
        address1: contact.address1 || null,
        city: contact.city || null,
        state: contact.state || null,
        postalCode: contact.postalCode || null,
        country: contact.country || null,
        companyName: contact.companyName || null,
        website: contact.website || null,
        timezone: contact.timezone || null,
        source: contact.source || null,
        dateAdded: contact.dateAdded ? new Date(contact.dateAdded) : null,
        dateUpdated: contact.dateUpdated ? new Date(contact.dateUpdated) : null,
        tags: contact.tags ? (Array.isArray(contact.tags) ? contact.tags.join(', ') : contact.tags) : null,
        customFields: contact.customFields ? JSON.stringify(contact.customFields) : null
    };
}

/**
 * Process manual sync for testing
 * @param {string} contactId - Contact ID to sync
 * @param {Object} context - Azure Functions context
 * @returns {Promise<Object>} - Sync result
 */
async function processManualSync(contactId, context) {
    // This would typically fetch the contact from GoHighLevel API
    // For now, just return a placeholder
    context.log(`Manual sync requested for contact: ${contactId}`);
    
    return {
        contactId,
        status: 'completed',
        message: 'Manual sync feature to be implemented'
    };
}

module.exports = {
    processGHLWebhook,
    insertContact,
    upsertContact,
    deleteContact,
    processManualSync
};