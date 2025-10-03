// Module for creating database and firewall rule on existing MySQL server
param existingMysqlServerName string
param existingMysqlResourceGroup string
param databaseName string = 'gohighlevel_sync'
param firewallRuleName string = 'AllowAzureServices-GHL'

// Reference to existing MySQL Flexible Server
resource existingMysqlServer 'Microsoft.DBforMySQL/flexibleServers@2023-12-30' existing = {
  name: existingMysqlServerName
}

// MySQL Database on existing server
resource mysqlDatabase 'Microsoft.DBforMySQL/flexibleServers/databases@2023-12-30' = {
  parent: existingMysqlServer
  name: databaseName
  properties: {
    charset: 'utf8mb4'
    collation: 'utf8mb4_unicode_ci'
  }
}

// Firewall rule to allow Azure services on existing server
resource mysqlFirewallRule 'Microsoft.DBforMySQL/flexibleServers/firewallRules@2023-12-30' = {
  parent: existingMysqlServer
  name: firewallRuleName
  properties: {
    startIpAddress: '0.0.0.0'
    endIpAddress: '0.0.0.0'
  }
}

output mysqlServerFqdn string = existingMysqlServer.properties.fullyQualifiedDomainName
output databaseName string = mysqlDatabase.name