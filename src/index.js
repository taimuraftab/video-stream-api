import { app } from "./app.js";
import { connectDB } from "./dB/index.js";

connectDB()
  .then(() => {
    const server = app.listen(process.env.PORT, () => {
      console.log(`Server is running on port ${process.env.PORT}`);
    });
    server.on("error", () => {
      console.log("Error in running server", error);
      process.exit(1);
    });
  })
  .catch((error) => {
    console.log("Something went wrong", error);
  });
