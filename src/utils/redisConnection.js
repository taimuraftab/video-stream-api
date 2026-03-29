import { createClient } from "redis";

const connectRedis = async () => {
  try {
    const client = createClient({
      username: process.env.REDIS_USERNAME,
      password: process.env.REDIS_PASSWORD,
      socket: {
        host: process.env.REDIS_HOST,
        port: process.env.REDIS_PORT,
      },
    });

    client.on("error", (err) => console.log("Redis Client Error", err));
    await client.connect();
    console.log("Redis is ready");

    return client;
  } catch (error) {
    console.log("Connection failed", error);
  }
};

const client = await connectRedis();
export { client };
