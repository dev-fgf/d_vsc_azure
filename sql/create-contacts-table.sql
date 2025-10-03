-- GoHighLevel Contacts Table Schema
-- Based on contacts.csv structure from GoHighLevel export
-- This table will be created in ghl-1.mysql.database.azure.com

CREATE DATABASE IF NOT EXISTS gohighlevel_sync;
USE gohighlevel_sync;

-- Drop table if exists (for development/testing)
DROP TABLE IF EXISTS contacts;

-- Create contacts table with all fields from GoHighLevel CSV
CREATE TABLE contacts (
    -- Primary keys and identifiers
    id VARCHAR(255) NOT NULL PRIMARY KEY COMMENT 'GoHighLevel unique contact ID',
    contact_id VARCHAR(255) NULL COMMENT 'Secondary contact identifier from GHL',
    
    -- Personal information
    first_name VARCHAR(100) NULL COMMENT 'Contact first name',
    last_name VARCHAR(100) NULL COMMENT 'Contact last name',
    email VARCHAR(255) NULL COMMENT 'Primary email address',
    phone VARCHAR(50) NULL COMMENT 'Primary phone number',
    
    -- Address information
    address1 VARCHAR(255) NULL COMMENT 'Primary address line',
    city VARCHAR(100) NULL COMMENT 'City',
    state VARCHAR(100) NULL COMMENT 'State/Province',
    postal_code VARCHAR(20) NULL COMMENT 'Postal/ZIP code',
    country VARCHAR(10) NULL COMMENT 'Country code (e.g., GB, US)',
    
    -- Company information
    company_name VARCHAR(255) NULL COMMENT 'Company/Organization name',
    website VARCHAR(255) NULL COMMENT 'Company website URL',
    
    -- System information
    timezone VARCHAR(50) NULL COMMENT 'Contact timezone (e.g., Europe/London)',
    source VARCHAR(255) NULL COMMENT 'Lead source (e.g., sign up form - newsletter)',
    
    -- Timestamps
    date_added DATETIME NULL COMMENT 'When contact was added to GHL',
    date_updated DATETIME NULL COMMENT 'Last update timestamp',
    
    -- Tags and custom fields
    tags TEXT NULL COMMENT 'Comma-separated tags from GHL',
    custom_fields JSON NULL COMMENT 'JSON array of custom field objects with id and value',
    
    -- Sync tracking
    sync_status ENUM('pending', 'synced', 'error') DEFAULT 'pending' COMMENT 'Sync status tracking',
    last_sync_at DATETIME NULL COMMENT 'Last successful sync timestamp',
    sync_error TEXT NULL COMMENT 'Last sync error message if any',
    
    -- Audit fields
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT 'Record creation timestamp',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT 'Record update timestamp',
    
    -- Indexes for performance
    INDEX idx_email (email),
    INDEX idx_phone (phone),
    INDEX idx_company (company_name),
    INDEX idx_source (source),
    INDEX idx_date_added (date_added),
    INDEX idx_date_updated (date_updated),
    INDEX idx_sync_status (sync_status),
    INDEX idx_last_sync (last_sync_at),
    
    -- Full-text search indexes
    FULLTEXT INDEX ft_name (first_name, last_name),
    FULLTEXT INDEX ft_company (company_name),
    FULLTEXT INDEX ft_tags (tags)
) ENGINE=InnoDB 
  DEFAULT CHARSET=utf8mb4 
  COLLATE=utf8mb4_unicode_ci 
  COMMENT='GoHighLevel contacts synchronized from webhook events';

-- Create view for easy querying of active contacts
CREATE OR REPLACE VIEW active_contacts AS
SELECT 
    id,
    CONCAT(COALESCE(first_name, ''), ' ', COALESCE(last_name, '')) AS full_name,
    email,
    phone,
    company_name,
    source,
    date_added,
    date_updated,
    tags,
    sync_status,
    last_sync_at
FROM contacts 
WHERE sync_status IN ('synced', 'pending')
ORDER BY date_updated DESC;

-- Create view for contacts with sync errors
CREATE OR REPLACE VIEW contacts_with_errors AS
SELECT 
    id,
    CONCAT(COALESCE(first_name, ''), ' ', COALESCE(last_name, '')) AS full_name,
    email,
    company_name,
    sync_status,
    sync_error,
    last_sync_at,
    updated_at
FROM contacts 
WHERE sync_status = 'error'
ORDER BY updated_at DESC;