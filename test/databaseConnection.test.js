const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const test = require("node:test");
const connectDatabase = require("../src/config/db");

test("database connection is cached and reused", async () => {
  const originalConnect = mongoose.connect;
  const originalUri = process.env.MONGODB_URI;
  const originalMongooseUri = process.env.MONGO_URI;
  let connectCalls = 0;

  process.env.MONGODB_URI = "mongodb://test.example.invalid/portfolio";
  delete process.env.MONGO_URI;
  mongoose.connect = async () => {
    connectCalls += 1;
    return mongoose;
  };

  try {
    await connectDatabase();
    await connectDatabase();
    assert.equal(connectCalls, 1);
  } finally {
    mongoose.connect = originalConnect;
    if (originalUri === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = originalUri;
    if (originalMongooseUri === undefined) delete process.env.MONGO_URI;
    else process.env.MONGO_URI = originalMongooseUri;
  }
});
