import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { createServer } from "node:http";
import { test } from "node:test";
import app from "../app.js";
import TelephonyConnection from "../models/TelephonyConnection.js";
import { encryptSecret } from "../services/telephony/provider.service.js";

const webhookSecret = "test-webhook-secret";
const rawBody = Buffer.from('{ "providerCallId": "" }\n');

const withWebhookServer = async (run) => {
  const originalFindOne = TelephonyConnection.findOne;
  const originalEncryptionKey = process.env.TELEPHONY_ENCRYPTION_KEY;
  process.env.TELEPHONY_ENCRYPTION_KEY = "11".repeat(32);
  const webhookSecretEncrypted = encryptSecret(webhookSecret);

  TelephonyConnection.findOne = () => {
    let selection;
    return {
      select(value) {
        selection = value;
        return this;
      },
      lean: async () => selection === "+webhookSecretEncrypted"
        ? { webhookSecretEncrypted }
        : { provider: "test-provider" },
    };
  };

  const server = createServer(app);
  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    const address = server.address();
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    TelephonyConnection.findOne = originalFindOne;
    if (originalEncryptionKey === undefined) {
      delete process.env.TELEPHONY_ENCRYPTION_KEY;
    } else {
      process.env.TELEPHONY_ENCRYPTION_KEY = originalEncryptionKey;
    }
  }
};

const sign = (body) => `sha256=${createHmac("sha256", webhookSecret).update(body).digest("hex")}`;

const sendWebhook = (url, signature) => fetch(`${url}/api/webhooks/telephony/events?test=1`, {
  method: "POST",
  headers: {
    "content-type": "application/json",
    "x-telephony-signature": signature,
  },
  body: rawBody,
});

test("telephony webhook validates a signature against the exact raw JSON bytes", async () => {
  await withWebhookServer(async (url) => {
    const response = await sendWebhook(url, sign(rawBody));
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.equal(body.error.code, "INVALID_WEBHOOK_EVENT");
  });
});

test("telephony webhook rejects an invalid signature before event processing", async () => {
  await withWebhookServer(async (url) => {
    const response = await sendWebhook(url, `sha256=${"0".repeat(64)}`);
    const body = await response.json();

    assert.equal(response.status, 401);
    assert.equal(body.error.code, "INVALID_WEBHOOK_SIGNATURE");
  });
});
