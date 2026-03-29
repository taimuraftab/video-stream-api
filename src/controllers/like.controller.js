import mongoose from "mongoose";
import { Like } from "../models/like.model.js";
import { apiError } from "../utils/apiError.js";
import { apiResp } from "../utils/apiResp.js";
import { isValidObjectId } from "../utils/obj_validation.js";
import { client } from "../utils/redisConnection.js";

const toggleVideoLike = async (req, res) => {
  const { videoId } = req.params;

  const checkingId = isValidObjectId(videoId);
  if (!checkingId) {
    throw new apiError(400, "Invalid video Id");
  }

  const likedVideoDoc = await Like.findOne({
    video: videoId,
    likedBy: req.user._id,
  });

  if (!likedVideoDoc) {
    const newLikedVideoDoc = await Like.create({
      video: videoId,
      likedBy: req.user?._id,
    });

    if (!newLikedVideoDoc) {
      throw new apiError(500, "Something went wrong while liking video");
    }
    return res
      .status(200)
      .json(new apiResp(200, newLikedVideoDoc, "Video liked successfully"));
  }

  const unnLikeVideo = await Like.deleteOne({
    $and: [{ video: videoId }, { likedBy: req.user?._id }],
  });

  if (unnLikeVideo.deletedCount === 0) {
    throw new apiError(500, "Something went wrong while unliking video");
  }

  return res
    .status(200)
    .json(new apiResp(200, {}, "Video unliked successfully"));
};

const toggleCommentLike = async (req, res) => {
  const { commentId } = req.params;

  const checkingId = isValidObjectId(commentId);
  if (!checkingId) {
    throw new apiError(400, "Invalid comment Id");
  }

  const likedCommentDoc = await Like.findOne({
    comment: commentId,
    likedBy: req.user._id,
  });

  if (!likedCommentDoc) {
    const newLikedCommentDoc = await Like.create({
      comment: commentId,
      likedBy: req.user?._id,
    });

    if (!newLikedCommentDoc) {
      throw new apiError(500, "Something went wrong while liking comment");
    }
    return res
      .status(200)
      .json(new apiResp(200, newLikedCommentDoc, "Comment liked successfully"));
  }

  const unLikeComment = await Like.deleteOne({
    comment: commentId,
    likedBy: req.user?._id,
  });

  if (unLikeComment.deletedCount === 0) {
    throw new apiError(500, "Something went wrong while unliking comment");
  }

  return res
    .status(200)
    .json(new apiResp(200, {}, "Comment unliked successfully"));
};

const toggleTweetLike = async (req, res) => {
  const { tweetId } = req.params;

  const checkingId = isValidObjectId(tweetId);
  if (!checkingId) {
    throw new apiError(400, "Invalid tweet Id");
  }

  const likedTweetDoc = await Like.findOne({
    tweet: tweetId,
    likedBy: req.user._id,
  });

  if (!likedTweetDoc) {
    const newLikedTweetDoc = await Like.create({
      tweet: tweetId,
      likedBy: req.user?._id,
    });

    if (!newLikedTweetDoc) {
      throw new apiError(500, "Something went wrong while liking tweet");
    }
    return res
      .status(200)
      .json(new apiResp(200, newLikedTweetDoc, "Tweet liked successfully"));
  }

  const unLikeTweet = await Like.deleteOne({
    tweet: tweetId,
    likedBy: req.user?._id,
  });

  if (unLikeTweet.deletedCount === 0) {
    throw new apiError(500, "Something went wrong while unliking tweet");
  }

  return res
    .status(200)
    .json(new apiResp(200, {}, "Tweet unliked successfully"));
};

const getLikedVideos = async (req, res) => {
  const cachedLikedVideos = await client.get(
    `getAllLikedVideos:${req.user._id}`,
  );
  if (cachedLikedVideos) {
    return res
      .status(200)
      .json(
        new apiResp(
          200,
          JSON.parse(cachedLikedVideos),
          "All liked videos fetched successfully",
        ),
      );
  }
  const likedVideos = await Like.aggregate([
    {
      $match: {
        likedBy: new mongoose.Types.ObjectId(req.user?._id),
      },
    },
    {
      $lookup: {
        from: "videos",
        localField: "video",
        foreignField: "_id",
        as: "videos",
        pipeline: [
          {
            $lookup: {
              from: "users",
              localField: "owner",
              foreignField: "_id",
              as: "owner",
              pipeline: [
                {
                  $project: {
                    fullName: 1,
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
          {
            $project: {
              videoFile: 1,
              thumbnail: 1,
              owner: 1,
              title: 1,
              duration: 1,
              views: 1,
            },
          },
        ],
      },
    },
    {
      $addFields: { likedVideos: "$videos" },
    },
    {
      $project: {
        likedby: 1,
        likedVideos: 1,
      },
    },
  ]);

  if (likedVideos.length === 0) {
    return res.status(200).json(new apiResp(200, {}, "No liked videos found"));
  }

  const saveToRedis = await client.set(
    `getAllLikedVideos:${req.user._id}`,
    JSON.stringify(likedVideos),
    {
      EX: 3600,
    },
  );

  return res
    .status(200)
    .json(new apiResp(200, likedVideos, "Liked vides fetched successfully"));
};

const getLikedComments = async (req, res) => {
  const cachedLikedComments = await client.get(
    `getAllLikedCommets:${req.user._id}`,
  );
  if (cachedLikedComments) {
    return res
      .status(200)
      .json(
        new apiResp(
          200,
          JSON.parse(cachedLikedComments),
          "All liked comments fetched successfully",
        ),
      );
  }
  const likedComments = await Like.aggregate([
    {
      $match: {
        likedBy: new mongoose.Types.ObjectId(req.user?._id),
      },
    },
    {
      $lookup: {
        from: "comments",
        localField: "comment",
        foreignField: "_id",
        as: "all_comments",
        pipeline: [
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
          {
            $lookup: {
              from: "videos",
              localField: "video",
              foreignField: "_id",
              as: "video",
              pipeline: [
                {
                  $project: {
                    videoFile: 1,
                  },
                },
              ],
            },
          },
          {
            $addFields: {
              video: {
                $first: "$video",
              },
            },
          },
          {
            $project: {
              content: 1,
              video: 1,
              owner: 1,
            },
          },
        ],
      },
    },
    {
      $addFields: {
        videoFile: "$video",
        comment: "$content",
        user: "$owner",
      },
    },
    {
      $project: {
        videoFile: 1,
        comment: 1,
        user: 1,
      },
    },
  ]);

  if (likedComments.length === 0) {
    return res
      .status(200)
      .json(new apiResp(200, {}, "No liked comments found"));
  }

  const saveToRedis = await client.set(
    `getAllLikedCommets:${req.user._id}`,
    JSON.stringify(likedComments),
    {
      EX: 3600,
    },
  );
  return res
    .status(200)
    .json(
      new apiResp(200, likedComments, "Liked comments fetched successfully"),
    );
};

const getLikedTweets = async (req, res) => {
  const cachedLikedTweets = await client.get(
    `getAllLikedTweets:${req.user._id}`,
  );
  if (cachedLikedTweets) {
    return res
      .status(200)
      .json(
        new apiResp(
          200,
          JSON.parse(cachedLikedTweets),
          "All liked tweets fetched successfully",
        ),
      );
  }
  const likedTweets = await Like.aggregate([
    {
      $match: {
        likedBy: new mongoose.Types.ObjectId(req.user?._id),
      },
    },
    {
      $lookup: {
        from: "tweets",
        localField: "tweet",
        foreignField: "_id",
        as: "all_tweets",
        pipeline: [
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
          {
            $project: {
              content: 1,
              owner: 1,
            },
          },
        ],
      },
    },
    {
      $addFields: {
        tweet: "$content",
        user: "$owner",
      },
    },
    {
      $project: {
        likedBy: 1,
        tweet: 1,
        user: 1,
      },
    },
  ]);

  if (likedTweets.length === 0) {
    return res.status(200).json(new apiResp(200, {}, "No liked tweets found"));
  }

  const saveToRedis = await client.set(
    `getAllLikedTweets:${req.user._id}`,
    JSON.stringify(likedTweets),
    {
      EX: 3600,
    },
  );
  return res
    .status(200)
    .json(new apiResp(200, likedTweets, "Liked tweets fetched successfully"));
};

export {
  toggleVideoLike,
  toggleCommentLike,
  toggleTweetLike,
  getLikedVideos,
  getLikedComments,
  getLikedTweets,
};
