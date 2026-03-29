import mongoose from "mongoose";
import { Video } from "../models/video.model.js";
import { uploadToCloudinary } from "../utils/cloudinary.js";
import { apiError } from "../utils/apiError.js";
import { apiResp } from "../utils/apiResp.js";
import { isValidObjectId } from "../utils/obj_validation.js";
import { client } from "../utils/redisConnection.js";

const publishVideo = async (req, res) => {
  const { title, description } = req.body;

  if (!(title && description)) {
    throw new apiError(400, "Title or description is missing");
  }

  const videoPath = req.files?.video[0]?.path;
  const thumbnailPath = req.files?.thumbnail[0]?.path;

  if (!(videoPath && thumbnailPath)) {
    throw new apiError(400, "Video or thumbnail file is missing");
  }

  const uploadedVideo = await uploadToCloudinary(videoPath);
  console.log(uploadedVideo);
  const uplaodedThumbnail = await uploadToCloudinary(thumbnailPath);

  if (!uploadedVideo) {
    throw new apiError(500, "Something went wrong while uploading the video");
  }
  if (!uplaodedThumbnail) {
    throw new apiError(
      500,
      "Something went wrong while uploading the thumbnail",
    );
  }

  const newVideo = await Video.create({
    title: title,
    description: description,
    videoFile: uploadedVideo?.url,
    thumbnail: uplaodedThumbnail?.url,
    duration: 0,
    owner: req.user?._id,
  });

  if (!newVideo) {
    throw new apiError(500, "Something went wrong while publishing video");
  }

  return res
    .status(200)
    .json(new apiResp(201, newVideo, "Video published successfully"));
};

const deleteVideo = async (req, res) => {
  const { videoId } = req.params;
  if (!videoId) {
    throw new apiError(400, "Video id is missing");
  }

  const checkingId = isValidObjectId(videoId);
  if (!checkingId) {
    throw new apiError(400, "Invalid video id");
  }

  const video = await Video.findById(videoId);
  if (!video) {
    throw new apiError(400, "Video doesnt exist");
  }

  if (video.owner.toString() !== req.user?._id.toString()) {
    throw new apiError(401, "You're not authorised to delete the video");
  }

  const delVideo = await video.deleteOne();
  if (delVideo.deletedCount === 0) {
    throw new apiError(500, "Something went wrong while deleting the video");
  }

  const allVideosKey = await client.keys(
    `getAllVideos:${video.owner.toString()}:*`,
  );
  if (allVideosKey.length !== 0) {
    const clearCacheforAllVideos = await client.del([...allVideosKey]);
  }
  const clearCacheforSingleVideo = await client.del([
    `getVideoById:${videoId}`,
  ]);

  return res
    .status(200)
    .json(new apiResp(200, delVideo, "Video deleted successfully"));
};

const updateVideo = async (req, res) => {
  const { videoId } = req.params;
  const { title, description } = req.body;

  let updatedVal = {};

  if (!videoId) {
    throw new apiError(400, "Video id is missing");
  }
  const checkingId = isValidObjectId(videoId);
  if (!checkingId) {
    throw new apiError(400, "Invalid video id");
  }

  let video = await Video.findById(videoId);
  if (!video) {
    throw new apiError(400, "Video doesnt exist");
  }

  if (video.owner.toString() !== req.user?._id.toString()) {
    throw new apiError(401, "Not authorised to update the video");
  }

  if (title) {
    updatedVal.title = title;
  }
  if (description) {
    updatedVal.description = description;
  }

  const videoPath = req.files?.video[0]?.path;
  const thumbnailPath = req.files?.thumbnail[0]?.path;
  let updatedVideo;
  let updatedThumbnail;

  if (videoPath) {
    updatedVideo = await uploadToCloudinary(videoPath);
    if (!updatedVideo) throw new apiError(500, "Video not updated");
    updatedVal.videoFile = updatedVideo?.url;
    updatedVal.views = 0;
  }
  if (thumbnailPath) {
    updatedThumbnail = await uploadToCloudinary(thumbnailPath);
    if (!updatedThumbnail) throw new apiError(500, "Thumbnail not updated");
    updatedVal.thumbnail = updatedThumbnail?.url;
  }

  const updatedData = await video.updateOne(updatedVal, {
    new: true,
  });
  if (!updatedData) {
    throw new apiError(500, "Couldnt update the required field this time.");
  }
  const allVideosKey = await client.keys(
    `getAllVideos:${video.owner.toString()}:*`,
  );
  if (allVideosKey.length !== 0) {
    const clearCacheforAllVideos = await client.del([...allVideosKey]);
  }
  const clearCacheforSingleVideo = await client.del([
    `getVideoById:${videoId}`,
  ]);
  video = { ...video, ...updatedVal };

  return res
    .status(200)
    .json(new apiResp(200, video, "Data updated successfully"));
};

const getVideoById = async (req, res) => {
  const { videoId } = req.params;

  if (!videoId) {
    throw new apiError(400, "Video id is missing");
  }
  const checkingId = isValidObjectId(videoId);
  if (!checkingId) {
    throw new apiError(400, "Invalid video id");
  }

  const cachedVideo = await client.get(`getVideoById:${videoId}`);
  if (cachedVideo) {
    return res
      .status(200)
      .json(
        new apiResp(
          200,
          JSON.parse(cachedVideo[0]),
          "Video fetched successfully",
        ),
      );
  }

  const video = await Video.aggregate([
    {
      $match: {
        _id: new mongoose.Types.ObjectId(videoId),
      },
    },
    {
      $lookup: {
        from: "users",
        localField: "owner",
        foreignField: "_id",
        as: "owner",
        pipeline: [{ $project: { username: 1, avatar: 1, fullName: 1 } }],
      },
    },
    {
      $addFields: {
        owner: {
          $first: "$owner",
        },
      },
    },
  ]);

  if (video.length === 0)
    return res.status(200).json(new apiResp(200, {}, "No video found"));

  const saveToRedis = await client.set(
    `getVideoById:${videoId}`,
    JSON.stringify(video),
    {
      EX: 3600,
    },
  );
  return res
    .status(200)
    .json(new apiResp(200, video[0], "Video fetched successfully"));
};

const getAllVideos = async (req, res) => {
  let {
    page = 1,
    limit = 10,
    query,
    sortBy = "createdAt",
    sortType = "DESC",
    userId,
  } = req.query;

  if (!userId) throw new apiError(400, "User id is missing");

  const checkingId = isValidObjectId(userId);
  if (!checkingId) throw new apiError(400, "Invalid user id");

  page = Number(page);
  limit = Number(limit);
  const skip = (page - 1) * limit;

  const titleObj = {};
  titleObj.owner = new mongoose.Types.ObjectId(userId);
  if (query) {
    titleObj.title = query;
  }

  const cachedVideos = await client.get(
    `getAllVideos:${userId}:${page}:${limit}:${query}:${sortBy}:${sortType}`,
  );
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

  const videos = await Video.aggregate([
    {
      $match: {
        ...titleObj,
      },
    },
    {
      $sort: {
        [sortBy]: sortType === "ASC" ? 1 : -1,
      },
    },
    {
      $skip: skip,
    },
    {
      $limit: limit,
    },
    {
      $lookup: {
        from: "users",
        localField: "owner",
        foreignField: "_id",
        as: "owner",
        pipeline: [
          {
            $project: {
              username: 1,
              avatar: 1,
            },
          },
        ],
      },
    },
    {
      $addFields: {
        owner: {
          $first: "$owner",
        },
      },
    },
  ]);

  const saveToRedis = await client.set(
    `getAllVideos:${userId}:${page}:${limit}:${query}:${sortBy}:${sortType}`,
    JSON.stringify(videos),
    {
      EX: 3600,
    },
  );

  if (videos.length === 0)
    return res.status(200).json(new apiResp(200, {}, "No video found"));

  return res
    .status(200)
    .json(new apiResp(200, videos, "All videos fetched successfully"));
};

export { publishVideo, deleteVideo, updateVideo, getVideoById, getAllVideos };
