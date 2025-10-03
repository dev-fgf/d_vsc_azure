const { app } = require('@azure/functions');

/**
 * Simple health check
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
                message: 'Basic health check working'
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
        context.log('Testing database connection...');
        
        try {
            const mysql = require('mysql2/promise');
            context.log('mysql2 package loaded');
            
            const config = {
                host: process.env.MYSQL_HOST || 'ghl-1.mysql.database.azure.com',
                user: process.env.MYSQL_USER || 'fgf1',
                password: process.env.MYSQL_PASSWORD || 'Ameli@2010',
                database: process.env.MYSQL_DATABASE || 'gohighlevel_sync',
                port: parseInt(process.env.MYSQL_PORT) || 3306,
                ssl: { rejectUnauthorized: false },
                connectTimeout: 15000,
                acquireTimeout: 15000,
                timeout: 15000
            };
            
            context.log('Attempting connection with config:', { ...config, password: '***' });
            
            const connection = await mysql.createConnection(config);
            context.log('Connection established');
            
            const [rows] = await connection.execute('SELECT COUNT(*) as count FROM contacts');
            context.log('Query executed successfully');
            
            await connection.end();
            context.log('Connection closed');
            
            return {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    status: 'success',
                    message: 'Database connection successful',
                    contactCount: rows[0].count,
                    timestamp: new Date().toISOString()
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
                    error: error.message,
                    stack: error.stack,
                    timestamp: new Date().toISOString()
                })
            };
        }
    }
});

/**
 * Simple webhook test (no database)
 */
app.http('webhook-test', {
    methods: ['POST'],
    authLevel: 'anonymous',
    route: 'test/webhook',
    handler: async (request, context) => {
        context.log('Simple webhook test received');
        
        try {
            const body = await request.text();
            const webhookData = JSON.parse(body);
            
            context.log('Webhook data:', JSON.stringify(webhookData, null, 2));
            
            return {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    status: 'success',
                    message: 'Webhook received successfully (no database)',
                    eventType: webhookData.type,
                    contactId: webhookData.contact?.id,
                    timestamp: new Date().toISOString()
                })
            };
            
        } catch (error) {
            context.log.error('Webhook test error:', error);
            return {
                status: 500,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    status: 'error',
                    message: 'Webhook test failed',
                    error: error.message,
                    timestamp: new Date().toISOString()
                })
            };
        }
    }
});