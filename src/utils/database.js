const mysql = require('mysql2/promise');
const { DefaultAzureCredential } = require('@azure/identity');
const { SecretClient } = require('@azure/keyvault-secrets');

/**
 * Get database connection with Azure Key Vault integration
 * @returns {Promise<mysql.Connection>} - MySQL connection
 */
async function getDatabaseConnection() {
    try {
        // Get connection details from environment or Key Vault
        const config = await getDatabaseConfig();
        
        const connection = await mysql.createConnection({
            host: config.host,
            port: config.port,
            user: config.username,
            password: config.password,
            database: config.database,
            ssl: config.ssl === 'true' ? {
                rejectUnauthorized: true,
                ca: undefined // Azure MySQL uses standard CA
            } : false,
            connectTimeout: 10000,
            acquireTimeout: 10000,
            timeout: 30000,
            reconnect: true
        });
        
        return connection;
        
    } catch (error) {
        console.error('Error creating database connection:', error);
        throw error;
    }
}

/**
 * Get database configuration from environment variables or Key Vault
 * @returns {Promise<Object>} - Database configuration
 */
async function getDatabaseConfig() {
    try {
        // First try environment variables (for local development)
        if (process.env.MYSQL_HOST && process.env.MYSQL_USERNAME && process.env.MYSQL_PASSWORD) {
            return {
                host: process.env.MYSQL_HOST,
                port: process.env.MYSQL_PORT || 3306,
                username: process.env.MYSQL_USERNAME,
                password: process.env.MYSQL_PASSWORD,
                database: process.env.MYSQL_DATABASE || 'gohighlevel_sync',
                ssl: process.env.MYSQL_SSL || 'true'
            };
        }
        
        // If not in environment, try Azure Key Vault
        const keyVaultUrl = process.env.KEY_VAULT_URL;
        if (keyVaultUrl) {
            const credential = new DefaultAzureCredential();
            const client = new SecretClient(keyVaultUrl, credential);
            
            const [host, username, password] = await Promise.all([
                client.getSecret('mysql-host'),
                client.getSecret('mysql-username'),
                client.getSecret('mysql-password')
            ]);
            
            return {
                host: host.value,
                port: 3306,
                username: username.value,
                password: password.value,
                database: 'gohighlevel_sync',
                ssl: 'true'
            };
        }
        
        throw new Error('Database configuration not found in environment variables or Key Vault');
        
    } catch (error) {
        console.error('Error getting database config:', error);
        throw error;
    }
}

/**
 * Test database connection
 * @returns {Promise<boolean>} - Connection test result
 */
async function testDatabaseConnection() {
    let connection;
    try {
        connection = await getDatabaseConnection();
        await connection.ping();
        return true;
    } catch (error) {
        console.error('Database connection test failed:', error);
        return false;
    } finally {
        if (connection) {
            await connection.end();
        }
    }
}

/**
 * Execute a query with error handling and connection management
 * @param {string} query - SQL query
 * @param {Array} params - Query parameters
 * @returns {Promise<Array>} - Query results
 */
async function executeQuery(query, params = []) {
    let connection;
    try {
        connection = await getDatabaseConnection();
        const [results] = await connection.execute(query, params);
        return results;
    } catch (error) {
        console.error('Error executing query:', error);
        throw error;
    } finally {
        if (connection) {
            await connection.end();
        }
    }
}

/**
 * Execute multiple queries in a transaction
 * @param {Array} queries - Array of {query, params} objects
 * @returns {Promise<Array>} - Array of results
 */
async function executeTransaction(queries) {
    let connection;
    try {
        connection = await getDatabaseConnection();
        await connection.beginTransaction();
        
        const results = [];
        for (const { query, params } of queries) {
            const [result] = await connection.execute(query, params);
            results.push(result);
        }
        
        await connection.commit();
        return results;
        
    } catch (error) {
        if (connection) {
            await connection.rollback();
        }
        console.error('Transaction failed:', error);
        throw error;
    } finally {
        if (connection) {
            await connection.end();
        }
    }
}

module.exports = {
    getDatabaseConnection,
    getDatabaseConfig,
    testDatabaseConnection,
    executeQuery,
    executeTransaction
};