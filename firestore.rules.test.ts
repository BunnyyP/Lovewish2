{
  "entities": {
    "UserProfile": {
      "title": "User Profile",
      "description": "Private customer account profile containing PII and account status",
      "type": "object",
      "properties": {
        "uid": { "type": "string", "maxLength": 128, "pattern": "^[a-zA-Z0-9_\\-]+$" },
        "email": { "type": "string", "format": "email", "maxLength": 200 },
        "fullName": { "type": "string", "maxLength": 120 },
        "mobile": { "type": "string", "maxLength": 30 },
        "role": { "type": "string", "enum": ["customer"] },
        "status": { "type": "string", "enum": ["pending", "active", "suspended", "deactivated"] },
        "createdAt": { "type": "string", "format": "date-time" },
        "updatedAt": { "type": "string", "format": "date-time" }
      },
      "required": ["uid", "email", "fullName", "role", "status", "createdAt", "updatedAt"]
    },
    "AdminUser": {
      "title": "Admin User",
      "description": "Trusted Super Admin identity record",
      "type": "object",
      "properties": {
        "uid": { "type": "string", "maxLength": 128, "pattern": "^[a-zA-Z0-9_\\-]+$" },
        "email": { "type": "string", "format": "email", "maxLength": 200 },
        "name": { "type": "string", "maxLength": 120 },
        "role": { "type": "string", "enum": ["super_admin"] },
        "createdAt": { "type": "string", "format": "date-time" }
      },
      "required": ["uid", "email", "role", "createdAt"]
    },
    "SurpriseCategory": {
      "title": "Surprise Category",
      "description": "Manageable occasion category (Birthday, Valentine, Anniversary, Proposal, etc.)",
      "type": "object",
      "properties": {
        "id": { "type": "string", "maxLength": 128, "pattern": "^[a-zA-Z0-9_\\-]+$" },
        "slug": { "type": "string", "maxLength": 80, "pattern": "^[a-zA-Z0-9_\\-]+$" },
        "name": { "type": "string", "maxLength": 120 },
        "tagline": { "type": "string", "maxLength": 200 },
        "description": { "type": "string", "maxLength": 1000 },
        "basePrice": { "type": "number" },
        "defaultTheme": { "type": "string", "maxLength": 60 },
        "isActive": { "type": "boolean" },
        "sortOrder": { "type": "number" },
        "updatedAt": { "type": "string", "format": "date-time" }
      },
      "required": ["id", "slug", "name", "basePrice", "isActive", "updatedAt"]
    },
    "PackagePlan": {
      "title": "Package Plan",
      "description": "Pricing tier associated with surprise categories",
      "type": "object",
      "properties": {
        "id": { "type": "string", "maxLength": 128, "pattern": "^[a-zA-Z0-9_\\-]+$" },
        "categoryId": { "type": "string", "maxLength": 128, "pattern": "^[a-zA-Z0-9_\\-]+$" },
        "name": { "type": "string", "maxLength": 120 },
        "description": { "type": "string", "maxLength": 500 },
        "price": { "type": "number" },
        "maxPhotos": { "type": "number" },
        "isActive": { "type": "boolean" },
        "isPopular": { "type": "boolean" },
        "allowedThemes": { "type": "array" },
        "maxOverlays": { "type": "number" },
        "enable3DScenes": { "type": "boolean" },
        "enableVoiceNotes": { "type": "boolean" },
        "enablePhotoBooth": { "type": "boolean" },
        "enableAllInteractiveModules": { "type": "boolean" },
        "updatedAt": { "type": "string", "format": "date-time" }
      },
      "required": ["id", "name", "price", "isActive", "updatedAt"]
    },
    "CustomerOrder": {
      "title": "Customer Order",
      "description": "Customer surprise purchase order linked to customer and package",
      "type": "object",
      "properties": {
        "id": { "type": "string", "maxLength": 128, "pattern": "^[a-zA-Z0-9_\\-]+$" },
        "orderCode": { "type": "string", "maxLength": 40, "pattern": "^[a-zA-Z0-9_\\-]+$" },
        "customerUid": { "type": "string", "maxLength": 128 },
        "customerName": { "type": "string", "maxLength": 120 },
        "customerMobile": { "type": "string", "maxLength": 30 },
        "customerEmail": { "type": "string", "maxLength": 200 },
        "partnerName": { "type": "string", "maxLength": 120 },
        "categoryId": { "type": "string", "maxLength": 128 },
        "categorySlug": { "type": "string", "maxLength": 80 },
        "categoryName": { "type": "string", "maxLength": 120 },
        "packageId": { "type": "string", "maxLength": 128 },
        "packageName": { "type": "string", "maxLength": 120 },
        "occasionDate": { "type": "string", "maxLength": 40 },
        "amount": { "type": "number" },
        "status": { "type": "string", "enum": ["pending_payment", "payment_submitted", "approved", "rejected", "cancelled"] },
        "paymentStatus": { "type": "string", "enum": ["pending", "submitted", "paid", "verified", "rejected", "refunded"] },
        "projectId": { "type": "string", "maxLength": 128 },
        "isGuestOrder": { "type": "boolean" },
        "orderAccessTokenHash": { "type": "string", "maxLength": 64, "pattern": "^[a-f0-9]{64}$" },
        "orderAccessTokenExpiresAt": { "type": "string", "maxLength": 60 },
        "linkedFromUid": { "type": "string", "maxLength": 128 },
        "createdAt": { "type": "string", "format": "date-time" },
        "updatedAt": { "type": "string", "format": "date-time" }
      },
      "required": ["id", "orderCode", "customerUid", "customerName", "customerMobile", "partnerName", "categoryId", "packageId", "amount", "status", "paymentStatus", "createdAt", "updatedAt"]
    },
    "PaymentRecord": {
      "title": "Payment Record",
      "description": "Manual UPI or gateway payment record with verification workflow",
      "type": "object",
      "properties": {
        "id": { "type": "string", "maxLength": 128, "pattern": "^[a-zA-Z0-9_\\-]+$" },
        "orderId": { "type": "string", "maxLength": 128, "pattern": "^[a-zA-Z0-9_\\-]+$" },
        "customerUid": { "type": "string", "maxLength": 128 },
        "amount": { "type": "number" },
        "method": { "type": "string", "enum": ["upi"] },
        "upiId": { "type": "string", "maxLength": 120 },
        "utrNumber": { "type": "string", "maxLength": 100 },
        "screenshotUrl": { "type": "string", "maxLength": 2000 },
        "status": { "type": "string", "enum": ["pending", "submitted", "paid", "verified", "rejected", "refunded"] },
        "adminNote": { "type": "string", "maxLength": 500 },
        "verifiedBy": { "type": "string", "maxLength": 128 },
        "createdAt": { "type": "string", "format": "date-time" },
        "updatedAt": { "type": "string", "format": "date-time" }
      },
      "required": ["id", "orderId", "customerUid", "amount", "method", "status", "createdAt", "updatedAt"]
    },
    "SurpriseProject": {
      "title": "Surprise Project",
      "description": "Isolated customer surprise configuration owned by a verified customer",
      "type": "object",
      "properties": {
        "id": { "type": "string", "maxLength": 128, "pattern": "^[a-zA-Z0-9_\\-]+$" },
        "shareId": { "type": "string", "maxLength": 128, "pattern": "^[a-zA-Z0-9_\\-]+$" },
        "ownerUid": { "type": "string", "maxLength": 128, "pattern": "^[a-zA-Z0-9_\\-]+$" },
        "orderId": { "type": "string", "maxLength": 128, "pattern": "^[a-zA-Z0-9_\\-]+$" },
        "categoryId": { "type": "string", "maxLength": 128 },
        "categorySlug": { "type": "string", "maxLength": 80 },
        "isPublic": { "type": "boolean" },
        "isActive": { "type": "boolean" },
        "config": { "type": "object" },
        "createdAt": { "type": "string", "format": "date-time" },
        "updatedAt": { "type": "string", "format": "date-time" }
      },
      "required": ["id", "shareId", "ownerUid", "orderId", "categorySlug", "isPublic", "isActive", "config", "createdAt", "updatedAt"]
    },
    "PublicShare": {
      "title": "Public Surprise Share",
      "description": "Sanitized recipient-facing surprise document keyed by shareId with zero PII or plaintext passwords",
      "type": "object",
      "properties": {
        "id": { "type": "string", "maxLength": 128, "pattern": "^[a-zA-Z0-9_\\-]+$" },
        "shareId": { "type": "string", "maxLength": 128, "pattern": "^[a-zA-Z0-9_\\-]+$" },
        "projectId": { "type": "string", "maxLength": 128, "pattern": "^[a-zA-Z0-9_\\-]+$" },
        "categoryId": { "type": "string", "maxLength": 128 },
        "categorySlug": { "type": "string", "maxLength": 80 },
        "title": { "type": "string", "maxLength": 200 },
        "isPublic": { "type": "boolean" },
        "isActive": { "type": "boolean" },
        "siteLockEnabled": { "type": "boolean" },
        "lockedPayload": { "type": "object" },
        "config": { "type": "object" },
        "viewCount": { "type": "number" },
        "updatedAt": { "type": "string", "format": "date-time" }
      },
      "required": ["id", "shareId", "projectId", "categorySlug", "isPublic", "isActive", "config", "updatedAt"]
    },
    "PaymentProof": {
      "title": "UPI Payment Proof Image",
      "description": "Private owner/admin-only compressed UPI screenshot stored under payments/{paymentId}/proof/latest for Spark free-tier persistence",
      "type": "object",
      "properties": {
        "paymentId": { "type": "string", "maxLength": 128, "pattern": "^[a-zA-Z0-9_\\-]+$" },
        "customerUid": { "type": "string", "maxLength": 128, "pattern": "^[a-zA-Z0-9_\\-]+$" },
        "fileName": { "type": "string", "maxLength": 120 },
        "mimeType": { "type": "string", "enum": ["image/jpeg", "image/webp", "image/png"] },
        "dataUrl": { "type": "string", "maxLength": 350000 },
        "createdAt": { "type": "string", "format": "date-time" },
        "updatedAt": { "type": "string", "format": "date-time" }
      },
      "required": ["paymentId", "customerUid", "mimeType", "dataUrl", "createdAt", "updatedAt"]
    },
    "PlatformSettings": {
      "title": "Platform Settings",
      "description": "Public branding, UPI payment configuration, and support settings managed by Super Admin",
      "type": "object",
      "properties": {
        "brandName": { "type": "string", "maxLength": 100 },
        "tagline": { "type": "string", "maxLength": 200 },
        "upiId": { "type": "string", "maxLength": 120 },
        "upiMerchantName": { "type": "string", "maxLength": 120 },
        "upiQrUrl": { "type": "string", "maxLength": 250000 },
        "paymentInstructions": { "type": "string", "maxLength": 2000 },
        "supportEmail": { "type": "string", "maxLength": 150 },
        "supportPhone": { "type": "string", "maxLength": 40 },
        "disabledThemes": { "type": "array" },
        "enableNewExperienceEngine": { "type": "boolean" },
        "updatedAt": { "type": "string", "format": "date-time" }
      },
      "required": ["brandName", "upiId", "updatedAt"]
    },
    "ActivityLog": {
      "title": "Activity Log",
      "description": "Immutable platform audit log for admin and security events",
      "type": "object",
      "properties": {
        "id": { "type": "string", "maxLength": 128, "pattern": "^[a-zA-Z0-9_\\-]+$" },
        "actorUid": { "type": "string", "maxLength": 128 },
        "actorRole": { "type": "string", "maxLength": 40 },
        "action": { "type": "string", "maxLength": 120 },
        "targetType": { "type": "string", "maxLength": 80 },
        "targetId": { "type": "string", "maxLength": 128 },
        "details": { "type": "string", "maxLength": 1000 },
        "createdAt": { "type": "string", "format": "date-time" }
      },
      "required": ["id", "actorUid", "action", "createdAt"]
    }
  },
  "firestore": {
    "/users/{userId}": {
      "schema": { "$ref": "#/entities/UserProfile" },
      "description": "Private customer profile documents restricted to owner and Super Admin"
    },
    "/admins/{adminId}": {
      "schema": { "$ref": "#/entities/AdminUser" },
      "description": "Super Admin registry documents"
    },
    "/categories/{categoryId}": {
      "schema": { "$ref": "#/entities/SurpriseCategory" },
      "description": "Occasion categories manageable by Super Admin"
    },
    "/packages/{packageId}": {
      "schema": { "$ref": "#/entities/PackagePlan" },
      "description": "Pricing packages manageable by Super Admin"
    },
    "/orders/{orderId}": {
      "schema": { "$ref": "#/entities/CustomerOrder" },
      "description": "Customer orders isolated by customerUid (immutable for customers; Super Admin may migrate legacy guest cust_ UIDs)"
    },
    "/payments/{paymentId}": {
      "schema": { "$ref": "#/entities/PaymentRecord" },
      "description": "UPI and payment proof records requiring Super Admin verification (Super Admin may migrate legacy guest cust_ UIDs)"
    },
    "/payments/{paymentId}/proof/{proofId}": {
      "schema": { "$ref": "#/entities/PaymentProof" },
      "description": "Private compressed UPI payment proof screenshot isolated to the order owner and Super Admin"
    },
    "/surpriseProjects/{projectId}": {
      "schema": { "$ref": "#/entities/SurpriseProject" },
      "description": "Private owner-isolated customer surprise projects (Super Admin may migrate legacy guest cust_ ownerUid)"
    },
    "/publicShares/{shareId}": {
      "schema": { "$ref": "#/entities/PublicShare" },
      "description": "Sanitized public recipient view of active surprises keyed by shareId (blocks PII, order/payment fields, tokens, and plaintext passwords)"
    },
    "/platformSettings/{settingId}": {
      "schema": { "$ref": "#/entities/PlatformSettings" },
      "description": "Public platform branding and UPI configuration"
    },
    "/activityLogs/{logId}": {
      "schema": { "$ref": "#/entities/ActivityLog" },
      "description": "Audit logs readable only by Super Admin"
    }
  }
}
