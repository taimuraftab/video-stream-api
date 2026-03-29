import mongoose from "mongoose";
import { apiError } from "../utils/apiError.js";
import { apiResp } from "../utils/apiResp.js";
import { isValidObjectId } from "../utils/obj_validation.js";
import { Video } from "../models/video.model.js";
import { client } from "../utils/redisConnection.js";

const getChannelStats = async (req, res) => {
  const totalVideos = await Video.countDocuments({
    owner: new mongoose.Types.ObjectId(req.user?._id),
  });

  const videos = await Video.find({ owner: req.user?._id }, "views");
  const totalViews = videos.reduce((acc, video) => acc + video.views, 0);

  const totalSubscribers = await Subscription.countDocuments({
    channel: new mongoose.Types.ObjectId(req.user?._id),
  });

  const videoIds = videos.map((v) => v._id);
  const totalLikes = await Like.find({ video: { $in: videoIds } });
  const totalLikesCount = totalLikes.length;

  const stats = {
    totalVideos,
    totalViews,
    totalSubscribers,
    totalLikesCount,
  };

  return res
    .status(200)
    .json(new apiResp(200, stats, "Channel stats fetched successfully"));
};

const getChannelVideos = async (req, res) => {
  const cachedVideos = await client.get(`getChannelVideos:${req.user?._id}`);
  if (cachedVideos) {
    return res
      .status(200)
      .json(
        new apiResp(
          200,
          JSON.parse(cachedVideos),
          "All videos fetched successfully",
        ),
      );
  }
  const allVideos = await Video.find(
    { owner: new mongoose.Types.ObjectId(req.user?._id) },
    "videoFile thumbnail title",
  );

  if (allVideos.length === 0) {
    return res
      .status(200)
      .json(new apiResp(200, {}, "No uploaded videos found"));
  }

  await client.set(
    `getChannelVideos:${req.user?._id}`,
    JSON.stringify(allVideos),
    {
      EX: 3600,
    },
  );
  return res
    .status(200)
    .json(new apiResp(200, allVideos, "All videos fetched successfully"));
};

export { getChannelStats, getChannelVideos };
