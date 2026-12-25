import mongoose from "mongoose";

// Xato chaqiruvchiga chiqadi: bazasiz bot ishga tushmasligi kerak (index.js)
export const connect = async (URI) => {
  const { connection } = await mongoose.connect(URI);
  console.log(`DB connected to: ${connection.host}`);
  return connection;
};
