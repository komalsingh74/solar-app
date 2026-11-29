
import mongoose from "mongoose";
import FollowUp from "../models/FollowUp.js";

const ensureCallLogIdIndex = async () => {
  const indexes = await FollowUp.collection.indexes();
  const callLogIndex = indexes.find((index) => (
    Object.keys(index.key || {}).length === 1 && index.key.callLogId === 1
  ));
  const hasExpectedPartialFilter = callLogIndex?.partialFilterExpression?.callLogId?.$type === "objectId";

  if (callLogIndex && (!callLogIndex.unique || !hasExpectedPartialFilter)) {
    await FollowUp.collection.dropIndex(callLogIndex.name);
    console.warn(`Replaced outdated FollowUp index: ${callLogIndex.name}`);
  }

  if (!callLogIndex || !callLogIndex.unique || !hasExpectedPartialFilter) {
    await FollowUp.collection.createIndex(
      { callLogId: 1 },
      {
        name: "callLogId_1",
        unique: true,
        partialFilterExpression: { callLogId: { $type: "objectId" } },
      },
    );
  }
};

const connectDB = async () => {
  const mongoUri = process.env.MONGO_URI;

  if (!mongoUri) {
    throw new Error("MONGO_URI is not configured");
  }

  mongoose.set("strictQuery", true);

  const connection = await mongoose.connect(mongoUri, {
    serverSelectionTimeoutMS: 10000,
    connectTimeoutMS: 10000,
  });

  await ensureCallLogIdIndex();

  console.log(
    `MongoDB connected: ${connection.connection.host}`
  );
};

export default connectDB;
