import mongoose from "mongoose";

const connectDB = async () => {
  try {
    const res = await mongoose.connect(process.env.DB_URL);
    console.log("DB connected Successfully");
  } catch (error) {
    console.log("Error in connecting DB", error);
    process.exit(1);
  }
};

export { connectDB };
