const crypto = require('crypto');
const { DefaultAzureCredential } = require('@azure/identity');
const { SecretClient } = require('@azure/keyvault-secrets');

/**
 * Validate GoHighLevel webhook signature for security
 * @param {string} body - Raw request body
 * @param {string} signature - Signature from x-ghl-signature header
 * @param {string} timestamp - Timestamp from x-ghl-timestamp header
 * @returns {Promise<boolean>} - Is signature valid
 */
async function validateWebhookSignature(body, signature, timestamp) {
    try {
        // Check if signature and timestamp are provided
        if (!signature || !timestamp) {
            console.warn('Missing signature or timestamp in webhook request');
            return false;
        }
        
        // Check timestamp to prevent replay attacks (within 5 minutes)
        const currentTime = Math.floor(Date.now() / 1000);
        const webhookTime = parseInt(timestamp);
        const timeDifference = Math.abs(currentTime - webhookTime);
        
        if (timeDifference > 300) { // 5 minutes
            console.warn('Webhook timestamp too old, possible replay attack');
            return false;
        }
        
        // Get webhook secret
        const webhookSecret = await getWebhookSecret();
        if (!webhookSecret) {
            console.error('Webhook secret not configured');
            return false;
        }
        
        // Create expected signature
        const payload = `${timestamp}.${body}`;
        const expectedSignature = crypto
            .createHmac('sha256', webhookSecret)
            .update(payload, 'utf8')
            .digest('hex');
        
        // Compare signatures using timing-safe comparison
        const providedSignature = signature.replace('sha256=', '');
        return crypto.timingSafeEqual(
            Buffer.from(expectedSignature, 'hex'),
            Buffer.from(providedSignature, 'hex')
        );
        
    } catch (error) {
        console.error('Error validating webhook signature:', error);
        return false;
    }
}

/**
 * Get webhook secret from environment or Key Vault
 * @returns {Promise<string>} - Webhook secret
 */
async function getWebhookSecret() {
    try {
        // First try environment variable (for local development)
        if (process.env.GHL_WEBHOOK_SECRET) {
            return process.env.GHL_WEBHOOK_SECRET;
        }
        
        // Try Azure Key Vault
        const keyVaultUrl = process.env.KEY_VAULT_URL;
        if (keyVaultUrl) {
            const credential = new DefaultAzureCredential();
            const client = new SecretClient(keyVaultUrl, credential);
            
            const secret = await client.getSecret('ghl-webhook-secret');
            return secret.value;
        }
        
        throw new Error('Webhook secret not found in environment or Key Vault');
        
    } catch (error) {
        console.error('Error getting webhook secret:', error);
        return null;
    }
}

/**
 * Generate API key for internal authentication
 * @returns {string} - Generated API key
 */
function generateApiKey() {
    return crypto.randomBytes(32).toString('hex');
}

/**
 * Hash password or secret for storage
 * @param {string} password - Password to hash
 * @param {string} salt - Optional salt (generated if not provided)
 * @returns {Object} - Hash and salt
 */
function hashPassword(password, salt = null) {
    if (!salt) {
        salt = crypto.randomBytes(16).toString('hex');
    }
    
    const hash = crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha512').toString('hex');
    
    return {
        hash,
        salt
    };
}

/**
 * Verify password against hash
 * @param {string} password - Password to verify
 * @param {string} hash - Stored hash
 * @param {string} salt - Stored salt
 * @returns {boolean} - Is password valid
 */
function verifyPassword(password, hash, salt) {
    const verifyHash = crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha512').toString('hex');
    return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(verifyHash, 'hex'));
}

/**
 * Create JWT-like token for internal authentication
 * @param {Object} payload - Token payload
 * @param {string} secret - Secret for signing
 * @param {number} expiresIn - Expiration time in seconds
 * @returns {string} - Signed token
 */
function createToken(payload, secret, expiresIn = 3600) {
    const header = {
        alg: 'HS256',
        typ: 'JWT'
    };
    
    const now = Math.floor(Date.now() / 1000);
    const tokenPayload = {
        ...payload,
        iat: now,
        exp: now + expiresIn
    };
    
    const headerBase64 = Buffer.from(JSON.stringify(header)).toString('base64url');
    const payloadBase64 = Buffer.from(JSON.stringify(tokenPayload)).toString('base64url');
    
    const signature = crypto
        .createHmac('sha256', secret)
        .update(`${headerBase64}.${payloadBase64}`)
        .digest('base64url');
    
    return `${headerBase64}.${payloadBase64}.${signature}`;
}

/**
 * Verify JWT-like token
 * @param {string} token - Token to verify
 * @param {string} secret - Secret for verification
 * @returns {Object|null} - Decoded payload or null if invalid
 */
function verifyToken(token, secret) {
    try {
        const [headerBase64, payloadBase64, signature] = token.split('.');
        
        if (!headerBase64 || !payloadBase64 || !signature) {
            return null;
        }
        
        // Verify signature
        const expectedSignature = crypto
            .createHmac('sha256', secret)
            .update(`${headerBase64}.${payloadBase64}`)
            .digest('base64url');
        
        if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature))) {
            return null;
        }
        
        // Decode payload
        const payload = JSON.parse(Buffer.from(payloadBase64, 'base64url').toString());
        
        // Check expiration
        const now = Math.floor(Date.now() / 1000);
        if (payload.exp && payload.exp < now) {
            return null;
        }
        
        return payload;
        
    } catch (error) {
        console.error('Error verifying token:', error);
        return null;
    }
}

module.exports = {
    validateWebhookSignature,
    getWebhookSecret,
    generateApiKey,
    hashPassword,
    verifyPassword,
    createToken,
    verifyToken
};