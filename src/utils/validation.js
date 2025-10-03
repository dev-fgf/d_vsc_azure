const Joi = require('joi');

/**
 * Validate GoHighLevel contact data structure
 * @param {Object} contact - Contact data to validate
 * @returns {Object} - Validation result with isValid and errors
 */
function validateContactData(contact) {
    const schema = Joi.object({
        id: Joi.string().required(),
        contactId: Joi.string().allow(null, ''),
        firstName: Joi.string().allow(null, '').max(100),
        lastName: Joi.string().allow(null, '').max(100),
        email: Joi.string().email().allow(null, '').max(255),
        phone: Joi.string().allow(null, '').max(50),
        address1: Joi.string().allow(null, '').max(255),
        city: Joi.string().allow(null, '').max(100),
        state: Joi.string().allow(null, '').max(100),
        postalCode: Joi.string().allow(null, '').max(20),
        country: Joi.string().allow(null, '').max(10),
        companyName: Joi.string().allow(null, '').max(255),
        website: Joi.string().uri().allow(null, '').max(255),
        timezone: Joi.string().allow(null, '').max(50),
        source: Joi.string().allow(null, '').max(255),
        dateAdded: Joi.alternatives().try(
            Joi.date().iso(),
            Joi.string().isoDate(),
            Joi.allow(null)
        ),
        dateUpdated: Joi.alternatives().try(
            Joi.date().iso(),
            Joi.string().isoDate(),
            Joi.allow(null)
        ),
        tags: Joi.alternatives().try(
            Joi.string(),
            Joi.array().items(Joi.string()),
            Joi.allow(null)
        ),
        customFields: Joi.alternatives().try(
            Joi.array().items(Joi.object({
                id: Joi.string().required(),
                value: Joi.alternatives().try(
                    Joi.string(),
                    Joi.number(),
                    Joi.boolean()
                )
            })),
            Joi.string(), // JSON string
            Joi.allow(null)
        )
    }).unknown(true); // Allow additional fields from GoHighLevel
    
    const { error, value } = schema.validate(contact);
    
    if (error) {
        return {
            isValid: false,
            errors: error.details.map(detail => detail.message),
            value: null
        };
    }
    
    return {
        isValid: true,
        errors: [],
        value
    };
}

/**
 * Validate webhook payload structure
 * @param {Object} payload - Webhook payload to validate
 * @returns {Object} - Validation result
 */
function validateWebhookPayload(payload) {
    const schema = Joi.object({
        type: Joi.string().required(),
        contact: Joi.object().required(),
        timestamp: Joi.alternatives().try(
            Joi.date().iso(),
            Joi.string().isoDate(),
            Joi.number()
        ),
        version: Joi.string()
    }).unknown(true);
    
    const { error, value } = schema.validate(payload);
    
    if (error) {
        return {
            isValid: false,
            errors: error.details.map(detail => detail.message),
            value: null
        };
    }
    
    return {
        isValid: true,
        errors: [],
        value
    };
}

/**
 * Sanitize and clean contact data
 * @param {Object} contact - Raw contact data
 * @returns {Object} - Cleaned contact data
 */
function sanitizeContactData(contact) {
    const cleaned = {};
    
    // String fields - trim whitespace and handle empty strings
    const stringFields = [
        'id', 'contactId', 'firstName', 'lastName', 'email', 'phone',
        'address1', 'city', 'state', 'postalCode', 'country',
        'companyName', 'website', 'timezone', 'source'
    ];
    
    stringFields.forEach(field => {
        if (contact[field] !== undefined) {
            const value = String(contact[field]).trim();
            cleaned[field] = value === '' ? null : value;
        }
    });
    
    // Date fields
    const dateFields = ['dateAdded', 'dateUpdated'];
    dateFields.forEach(field => {
        if (contact[field]) {
            try {
                cleaned[field] = new Date(contact[field]);
                // Validate the date
                if (isNaN(cleaned[field].getTime())) {
                    cleaned[field] = null;
                }
            } catch (error) {
                cleaned[field] = null;
            }
        } else {
            cleaned[field] = null;
        }
    });
    
    // Tags - handle array or string
    if (contact.tags) {
        if (Array.isArray(contact.tags)) {
            cleaned.tags = contact.tags
                .filter(tag => tag && typeof tag === 'string')
                .map(tag => tag.trim())
                .filter(tag => tag.length > 0)
                .join(', ');
        } else if (typeof contact.tags === 'string') {
            cleaned.tags = contact.tags.trim() || null;
        }
    } else {
        cleaned.tags = null;
    }
    
    // Custom fields - ensure proper JSON structure
    if (contact.customFields) {
        try {
            if (typeof contact.customFields === 'string') {
                // Parse JSON string
                cleaned.customFields = JSON.parse(contact.customFields);
            } else if (Array.isArray(contact.customFields)) {
                cleaned.customFields = contact.customFields;
            } else {
                cleaned.customFields = null;
            }
            
            // Validate custom fields structure
            if (cleaned.customFields && Array.isArray(cleaned.customFields)) {
                cleaned.customFields = cleaned.customFields.filter(field => 
                    field && typeof field === 'object' && field.id
                );
            }
            
        } catch (error) {
            console.warn('Invalid custom fields JSON:', error);
            cleaned.customFields = null;
        }
    } else {
        cleaned.customFields = null;
    }
    
    return cleaned;
}

/**
 * Validate email format
 * @param {string} email - Email to validate
 * @returns {boolean} - Is valid email
 */
function isValidEmail(email) {
    if (!email || typeof email !== 'string') return false;
    
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email.trim().toLowerCase());
}

/**
 * Validate phone number format (basic validation)
 * @param {string} phone - Phone number to validate
 * @returns {boolean} - Is valid phone
 */
function isValidPhone(phone) {
    if (!phone || typeof phone !== 'string') return false;
    
    // Remove all non-digit characters for validation
    const digits = phone.replace(/\D/g, '');
    
    // Should have at least 7 digits (minimum for a valid phone)
    // and no more than 15 (international standard)
    return digits.length >= 7 && digits.length <= 15;
}

/**
 * Validate URL format
 * @param {string} url - URL to validate
 * @returns {boolean} - Is valid URL
 */
function isValidUrl(url) {
    if (!url || typeof url !== 'string') return false;
    
    try {
        new URL(url);
        return true;
    } catch (error) {
        return false;
    }
}

module.exports = {
    validateContactData,
    validateWebhookPayload,
    sanitizeContactData,
    isValidEmail,
    isValidPhone,
    isValidUrl
};