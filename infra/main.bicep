// Azure resources for SafeBite, chosen to stay within free allowances:
//   web app   Static Web Apps (Free plan)
//   backend   Container Apps, scaled to zero when idle
//   database  PostgreSQL Flexible Server, smallest size (free for 12 months)
//
// Deployed by infra/setup.sh. No passwords: the backend and GitHub Actions each
// sign in with their own managed identity.

@description('Region for the backend.')
param location string = resourceGroup().location

@description('Region for the database. Student subscriptions may allow it in fewer regions.')
param databaseLocation string = 'northcentralus'

@description('Region for the web app. Static Web Apps supports only a few.')
@allowed(['westus2', 'centralus', 'eastus2', 'westeurope', 'eastasia'])
param webLocation string = 'westus2'

@description('Backend container image, for example ghcr.io/owner/safebite-server:latest.')
param image string

@description('Sign-in name of the person who administers the database.')
param databaseAdminLogin string

@description('Entra object ID of that person.')
param databaseAdminObjectId string

@description('Entra application ID for admin sign-in. Empty keeps admin endpoints closed.')
param entraClientId string = ''

@description('Comma-separated Entra object IDs of SafeBite admins.')
param adminObjectIds string = ''

@description('GitHub Actions token subjects allowed to deploy.')
param githubSubjects array

var suffix = uniqueString(resourceGroup().id)
var databaseName = 'safebite'
var contributorRoleId = 'b24988ac-6180-42a0-ab88-20f7382dd24c'

// --- Identities ---------------------------------------------------------------

resource appIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: 'safebite-app-${suffix}'
  location: location
}

resource deployIdentity 'Microsoft.ManagedIdentity/userAssignedIdentities@2023-01-31' = {
  name: 'safebite-deploy-${suffix}'
  location: location
}

// Azure rejects parallel changes to one identity's credentials.
@batchSize(1)
resource githubCredentials 'Microsoft.ManagedIdentity/userAssignedIdentities/federatedIdentityCredentials@2023-01-31' = [
  for (subject, i) in githubSubjects: {
    parent: deployIdentity
    name: 'github-${i}'
    properties: {
      issuer: 'https://token.actions.githubusercontent.com'
      subject: subject
      audiences: ['api://AzureADTokenExchange']
    }
  }
]

// Lets GitHub Actions deploy to this resource group and nothing else.
resource deployRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(resourceGroup().id, deployIdentity.id, contributorRoleId)
  properties: {
    principalId: deployIdentity.properties.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', contributorRoleId)
  }
}

// --- Database -------------------------------------------------------------------

// These settings match the 12-month free allowance: one B1ms server running all
// month with 32 GB of storage. A larger size or a second server is billed.
resource postgres 'Microsoft.DBforPostgreSQL/flexibleServers@2024-08-01' = {
  name: 'safebite-app-${suffix}'
  location: databaseLocation
  sku: {
    name: 'Standard_B1ms'
    tier: 'Burstable'
  }
  properties: {
    version: '19'
    storage: {
      storageSizeGB: 32
      autoGrow: 'Disabled'
    }
    backup: {
      backupRetentionDays: 7
      geoRedundantBackup: 'Disabled'
    }
    highAvailability: {
      mode: 'Disabled'
    }
    authConfig: {
      activeDirectoryAuth: 'Enabled'
      passwordAuth: 'Disabled'
      tenantId: tenant().tenantId
    }
    network: {
      publicNetworkAccess: 'Enabled'
    }
  }
}

// The server accepts one change at a time, so each step waits for the last.
resource database 'Microsoft.DBforPostgreSQL/flexibleServers/databases@2024-08-01' = {
  parent: postgres
  name: databaseName
}

// The backend has no fixed address, so the firewall admits Azure as a whole.
// Signing in still needs an Entra identity the database knows.
resource allowAzure 'Microsoft.DBforPostgreSQL/flexibleServers/firewallRules@2024-08-01' = {
  parent: postgres
  name: 'AllowAzure'
  properties: {
    startIpAddress: '0.0.0.0'
    endIpAddress: '0.0.0.0'
  }
  dependsOn: [database]
}

resource databaseAdmin 'Microsoft.DBforPostgreSQL/flexibleServers/administrators@2024-08-01' = {
  parent: postgres
  name: databaseAdminObjectId
  properties: {
    principalName: databaseAdminLogin
    principalType: 'User'
    tenantId: tenant().tenantId
  }
  dependsOn: [allowAzure]
}

// --- Web app --------------------------------------------------------------------

resource web 'Microsoft.Web/staticSites@2023-12-01' = {
  name: 'safebite-web'
  location: webLocation
  sku: {
    name: 'Free'
    tier: 'Free'
  }
  properties: {}
}

// --- Backend --------------------------------------------------------------------

resource environment 'Microsoft.App/managedEnvironments@2024-03-01' = {
  name: 'safebite-env'
  location: location
  properties: {
    workloadProfiles: [
      {
        name: 'Consumption'
        workloadProfileType: 'Consumption'
      }
    ]
  }
}

resource api 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'safebite-api'
  location: location
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: {
      '${appIdentity.id}': {}
    }
  }
  properties: {
    managedEnvironmentId: environment.id
    workloadProfileName: 'Consumption'
    configuration: {
      activeRevisionsMode: 'Single'
      ingress: {
        external: true
        targetPort: 4000
        allowInsecure: false
      }
    }
    template: {
      containers: [
        {
          name: 'api'
          image: image
          resources: {
            cpu: json('0.25')
            memory: '0.5Gi'
          }
          env: [
            { name: 'PORT', value: '4000' }
            // No password: the backend signs in with its managed identity.
            {
              name: 'DATABASE_URL'
              value: 'postgres://${appIdentity.name}@${postgres.properties.fullyQualifiedDomainName}/${databaseName}'
            }
            { name: 'AZURE_CLIENT_ID', value: appIdentity.properties.clientId }
            { name: 'ALLOWED_ORIGINS', value: 'https://${web.properties.defaultHostname}' }
            { name: 'ENTRA_TENANT_ID', value: tenant().tenantId }
            { name: 'ENTRA_CLIENT_ID', value: entraClientId }
            { name: 'ADMIN_OBJECT_IDS', value: adminObjectIds }
          ]
        }
      ]
      // One small instance at most, so heavy traffic slows down rather than costs more.
      scale: {
        minReplicas: 0
        maxReplicas: 1
      }
    }
  }
}

output appIdentityName string = appIdentity.name
output deployClientId string = deployIdentity.properties.clientId
output appIdentityObjectId string = appIdentity.properties.principalId
output databaseHost string = postgres.properties.fullyQualifiedDomainName
output databaseName string = databaseName
output apiUrl string = 'https://${api.properties.configuration.ingress.fqdn}'
output webUrl string = 'https://${web.properties.defaultHostname}'
