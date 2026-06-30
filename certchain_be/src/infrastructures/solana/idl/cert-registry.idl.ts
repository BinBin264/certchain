export const certRegistryIdl = {
  "address": "9rxjfThnqgj1hy74ZxjG3eyJv3npoYv7dbz283wzAKqf",
  "metadata": {
    "name": "cert_registry",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "CertChain certificate registry smart contract"
  },
  "instructions": [
    {
      "name": "initialize_issuer",
      "discriminator": [
        231,
        164,
        134,
        90,
        62,
        217,
        189,
        118
      ],
      "accounts": [
        {
          "name": "issuer_config",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  105,
                  115,
                  115,
                  117,
                  101,
                  114,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              },
              {
                "kind": "account",
                "path": "authority"
              }
            ]
          }
        },
        {
          "name": "authority",
          "writable": true,
          "signer": true
        },
        {
          "name": "system_program",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "issuer_name",
          "type": "string"
        },
        {
          "name": "issuer_code",
          "type": "string"
        }
      ]
    },
    {
      "name": "issue_certificate",
      "discriminator": [
        61,
        197,
        55,
        28,
        159,
        18,
        132,
        128
      ],
      "accounts": [
        {
          "name": "issuer_config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  105,
                  115,
                  115,
                  117,
                  101,
                  114,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              },
              {
                "kind": "account",
                "path": "issuer_config.authority",
                "account": "IssuerConfig"
              }
            ]
          }
        },
        {
          "name": "certificate_record",
          "docs": [
            "trả về CertificateAlreadyExists khi cố issue trùng cert_id."
          ],
          "writable": true
        },
        {
          "name": "authority",
          "writable": true,
          "signer": true,
          "relations": [
            "issuer_config"
          ]
        },
        {
          "name": "system_program",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "certificate_id",
          "type": "string"
        },
        {
          "name": "certificate_hash",
          "type": "string"
        },
        {
          "name": "metadata_uri",
          "type": "string"
        },
        {
          "name": "candidate_ref",
          "type": "string"
        },
        {
          "name": "issued_at",
          "type": "i64"
        }
      ]
    },
    {
      "name": "revoke_certificate",
      "discriminator": [
        236,
        5,
        130,
        119,
        9,
        164,
        130,
        122
      ],
      "accounts": [
        {
          "name": "issuer_config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  105,
                  115,
                  115,
                  117,
                  101,
                  114,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              },
              {
                "kind": "account",
                "path": "issuer_config.authority",
                "account": "IssuerConfig"
              }
            ]
          }
        },
        {
          "name": "certificate_record",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  101,
                  114,
                  116,
                  105,
                  102,
                  105,
                  99,
                  97,
                  116,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "issuer_config"
              },
              {
                "kind": "account",
                "path": "certificate_record.certificate_id",
                "account": "CertificateRecord"
              }
            ]
          }
        },
        {
          "name": "authority",
          "signer": true,
          "relations": [
            "issuer_config"
          ]
        }
      ],
      "args": [
        {
          "name": "revoked_at",
          "type": "i64"
        },
        {
          "name": "revoke_reason",
          "type": "string"
        }
      ]
    },
    {
      "name": "update_metadata_uri",
      "discriminator": [
        27,
        40,
        178,
        7,
        93,
        135,
        196,
        102
      ],
      "accounts": [
        {
          "name": "issuer_config",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  105,
                  115,
                  115,
                  117,
                  101,
                  114,
                  95,
                  99,
                  111,
                  110,
                  102,
                  105,
                  103
                ]
              },
              {
                "kind": "account",
                "path": "issuer_config.authority",
                "account": "IssuerConfig"
              }
            ]
          }
        },
        {
          "name": "certificate_record",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  101,
                  114,
                  116,
                  105,
                  102,
                  105,
                  99,
                  97,
                  116,
                  101
                ]
              },
              {
                "kind": "account",
                "path": "issuer_config"
              },
              {
                "kind": "account",
                "path": "certificate_record.certificate_id",
                "account": "CertificateRecord"
              }
            ]
          }
        },
        {
          "name": "authority",
          "signer": true,
          "relations": [
            "issuer_config"
          ]
        }
      ],
      "args": [
        {
          "name": "metadata_uri",
          "type": "string"
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "CertificateRecord",
      "discriminator": [
        250,
        87,
        4,
        127,
        86,
        3,
        52,
        240
      ]
    },
    {
      "name": "IssuerConfig",
      "discriminator": [
        238,
        244,
        71,
        221,
        254,
        169,
        247,
        237
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "Unauthorized",
      "msg": "Caller is not authorized to perform this action."
    },
    {
      "code": 6001,
      "name": "CertificateAlreadyExists",
      "msg": "Certificate already exists."
    },
    {
      "code": 6002,
      "name": "CertificateAlreadyRevoked",
      "msg": "Certificate is already revoked."
    },
    {
      "code": 6003,
      "name": "InvalidInput",
      "msg": "Invalid input."
    },
    {
      "code": 6004,
      "name": "MetadataTooLong",
      "msg": "Metadata URI is too long."
    },
    {
      "code": 6005,
      "name": "HashTooLong",
      "msg": "Certificate hash is too long."
    },
    {
      "code": 6006,
      "name": "CertificateIdTooLong",
      "msg": "Certificate ID is too long."
    },
    {
      "code": 6007,
      "name": "CandidateRefTooLong",
      "msg": "Candidate reference is too long."
    },
    {
      "code": 6008,
      "name": "RevokeReasonTooLong",
      "msg": "Revoke reason is too long."
    },
    {
      "code": 6009,
      "name": "IssuerNameTooLong",
      "msg": "Issuer name is too long."
    },
    {
      "code": 6010,
      "name": "IssuerCodeTooLong",
      "msg": "Issuer code is too long."
    }
  ],
  "types": [
    {
      "name": "CertificateRecord",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "issuer",
            "type": "pubkey"
          },
          {
            "name": "certificate_id",
            "type": "string"
          },
          {
            "name": "certificate_hash",
            "type": "string"
          },
          {
            "name": "candidate_ref",
            "type": "string"
          },
          {
            "name": "issued_at",
            "type": "i64"
          },
          {
            "name": "metadata_uri",
            "type": "string"
          },
          {
            "name": "revoked",
            "type": "bool"
          },
          {
            "name": "revoked_at",
            "type": {
              "option": "i64"
            }
          },
          {
            "name": "revoke_reason",
            "type": {
              "option": "string"
            }
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "IssuerConfig",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "authority",
            "type": "pubkey"
          },
          {
            "name": "issuer_name",
            "type": "string"
          },
          {
            "name": "issuer_code",
            "type": "string"
          },
          {
            "name": "created_at",
            "type": "i64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    }
  ]
} as const;
