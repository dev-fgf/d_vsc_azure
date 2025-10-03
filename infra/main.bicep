// Main Bicep template for GoHighLevel Azure MySQL integration
// This template creates all required Azure resources for the integration

@description('Environment name (dev, staging, prod)')
@allowed(['dev', 'staging', 'prod'])
param environment string = 'dev'

@description('Primary Azure region for deployment')
param location string = 'Canada Central'

@description('Project name prefix for resource naming')
param projectName string = 'ghl-integration'

@description('Existing MySQL server resource group')
param existingMysqlResourceGroup string = 'defaultresourcegroup-ccan'

@description('MySQL administrator username for existing server')
@secure()
param mysqlAdminUsername string

@description('MySQL administrator password for existing server')
@secure()
param mysqlAdminPassword string

@description('GoHighLevel webhook secret for signature validation')
@secure()
param ghlWebhookSecret string

// Variables for consistent naming
var resourceNamePrefix = '${projectName}-${environment}'
var keyVaultName = '${resourceNamePrefix}-kv'
var functionAppName = '${resourceNamePrefix}-func'
var existingMysqlServerName = 'ghl-1' // Existing server name
var storageAccountName = replace('${resourceNamePrefix}st', '-', '')
var appInsightsName = '${resourceNamePrefix}-ai'
var appServicePlanName = '${resourceNamePrefix}-asp'

// Module to setup database and firewall rule on existing MySQL server
module mysqlSetup 'mysql-setup.bicep' = {
  name: 'mysql-setup'
  scope: resourceGroup(existingMysqlResourceGroup)
  params: {
    existingMysqlServerName: existingMysqlServerName
    existingMysqlResourceGroup: existingMysqlResourceGroup
  }
}

// Key Vault for storing secrets
resource keyVault 'Microsoft.KeyVault/vaults@2023-07-01' = {
  name: keyVaultName
  location: location
  properties: {
    sku: {
      family: 'A'
      name: 'standard'
    }
    tenantId: tenant().tenantId
    accessPolicies: []
    enableRbacAuthorization: false
    enableSoftDelete: true
    softDeleteRetentionInDays: 7
    enablePurgeProtection: true
  }
}

// Store MySQL credentials in Key Vault
resource mysqlHostSecret 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: keyVault
  name: 'mysql-host'
  properties: {
    value: mysqlSetup.outputs.mysqlServerFqdn
  }
}

resource mysqlUsernameSecret 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: keyVault
  name: 'mysql-username'
  properties: {
    value: mysqlAdminUsername
  }
}

resource mysqlPasswordSecret 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: keyVault
  name: 'mysql-password'
  properties: {
    value: mysqlAdminPassword
  }
}

resource ghlWebhookSecretKv 'Microsoft.KeyVault/vaults/secrets@2023-07-01' = {
  parent: keyVault
  name: 'ghl-webhook-secret'
  properties: {
    value: ghlWebhookSecret
  }
}

// Storage Account for Function App
resource storageAccount 'Microsoft.Storage/storageAccounts@2023-04-01' = {
  name: storageAccountName
  location: location
  sku: {
    name: 'Standard_LRS'
  }
  kind: 'StorageV2'
  properties: {
    accessTier: 'Hot'
    allowBlobPublicAccess: false
    allowSharedKeyAccess: true
    supportsHttpsTrafficOnly: true
    minimumTlsVersion: 'TLS1_2'
  }
}

// Application Insights for monitoring
resource appInsights 'Microsoft.Insights/components@2020-02-02' = {
  name: appInsightsName
  location: location
  kind: 'web'
  properties: {
    Application_Type: 'web'
    Request_Source: 'rest'
    RetentionInDays: 30
    publicNetworkAccessForIngestion: 'Enabled'
    publicNetworkAccessForQuery: 'Enabled'
  }
}

// App Service Plan for Function App
resource appServicePlan 'Microsoft.Web/serverfarms@2023-12-01' = {
  name: appServicePlanName
  location: location
  sku: {
    name: 'Y1'
    tier: 'Dynamic'
  }
  properties: {
    reserved: false
  }
}

// Function App
resource functionApp 'Microsoft.Web/sites@2023-12-01' = {
  name: functionAppName
  location: location
  kind: 'functionapp'
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    serverFarmId: appServicePlan.id
    httpsOnly: true
    reserved: false
    siteConfig: {
      appSettings: [
        {
          name: 'AzureWebJobsStorage'
          value: 'DefaultEndpointsProtocol=https;AccountName=${storageAccount.name};AccountKey=${storageAccount.listKeys().keys[0].value};EndpointSuffix=core.windows.net'
        }
        {
          name: 'WEBSITE_CONTENTAZUREFILECONNECTIONSTRING'
          value: 'DefaultEndpointsProtocol=https;AccountName=${storageAccount.name};AccountKey=${storageAccount.listKeys().keys[0].value};EndpointSuffix=core.windows.net'
        }
        {
          name: 'WEBSITE_CONTENTSHARE'
          value: functionAppName
        }
        {
          name: 'FUNCTIONS_EXTENSION_VERSION'
          value: '~4'
        }
        {
          name: 'FUNCTIONS_WORKER_RUNTIME'
          value: 'node'
        }
        {
          name: 'WEBSITE_NODE_DEFAULT_VERSION'
          value: '~18'
        }
        {
          name: 'APPLICATIONINSIGHTS_CONNECTION_STRING'
          value: appInsights.properties.ConnectionString
        }
        {
          name: 'KEY_VAULT_URL'
          value: keyVault.properties.vaultUri
        }
        {
          name: 'MYSQL_HOST'
          value: mysqlSetup.outputs.mysqlServerFqdn
        }
        {
          name: 'MYSQL_DATABASE'
          value: 'gohighlevel_sync'
        }
        {
          name: 'MYSQL_PORT'
          value: '3306'
        }
        {
          name: 'MYSQL_SSL'
          value: 'true'
        }
      ]
      ftpsState: 'FtpsOnly'
      minTlsVersion: '1.2'
      cors: {
        allowedOrigins: ['https://portal.azure.com']
        supportCredentials: false
      }
    }
  }
}

// Module to add Key Vault access policy for Function App
module keyVaultAccess 'keyvault-access.bicep' = {
  name: 'keyvault-access'
  params: {
    keyVaultName: keyVault.name
    functionAppPrincipalId: functionApp.identity.principalId
  }
  dependsOn: [
    functionApp
    keyVault
  ]
}

// Outputs for deployment verification and configuration
output functionAppName string = functionApp.name
output functionAppUrl string = 'https://${functionApp.properties.defaultHostName}'
output webhookUrl string = 'https://${functionApp.properties.defaultHostName}/api/webhook/ghl'
output mysqlServerName string = existingMysqlServerName
output mysqlServerFqdn string = mysqlSetup.outputs.mysqlServerFqdn
output keyVaultName string = keyVault.name
output keyVaultUrl string = keyVault.properties.vaultUri
output storageAccountName string = storageAccount.name
output appInsightsName string = appInsights.name
output resourceGroupName string = resourceGroup().name
output existingMysqlResourceGroup string = existingMysqlResourceGroup