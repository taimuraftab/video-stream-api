import mongoose from "mongoose";
import { Comment } from "../models/comment.model.js";
import { User } from "../models/user.model.js";
import { apiResp } from "../utils/apiResp.js";
import { apiError } from "../utils/apiError.js";
import { client } from "../utils/redisConnection.js";

const addComment = async (req, res) => {
  const { comment } = req.body;
  const { videoID } = req.params;

  if (!(comment && videoID)) {
    throw new apiError(400, "Comment & videoID is missing");
  }

  const user = await User.findById(req.user._id);
  if (!user) {
    throw new apiError(401, "Please login to comment");
  }
  console.log(req.user._id);

  const newComment = await Comment.create({
    content: comment,
    video: new mongoose.Types.ObjectId(videoID),
    owner: req.user._id,
  });

  return res
    .status(200)
    .json(new apiResp(200, newComment, "Comment added successfully"));
};

const updateComment = async (req, res) => {
  const { commentId } = req.params;
  const { commentBody } = req.body;

  if (!commentId) {
    throw new apiError(400, "Comment ID is missing");
  }
  if (!commentBody) {
    throw new apiError(400, "Comment is required");
  }

  const savedComment = await Comment.findById(commentId);

  if (!savedComment) {
    throw new apiError(400, "No comment found");
  }
  if (savedComment.owner.toString() !== req.user._id.toString()) {
    throw new apiError(401, "You are not allowed to updated comment");
  }

  const updatedComment = await Comment.findByIdAndUpdate(
    commentId,
    {
      $set: {
        content: commentBody,
      },
    },
    {
      new: true,
    },
  ).select("content");

  if (!updatedComment) {
    throw new apiError(500, "Couldnt update the comment this time.");
  }

  const allCommentsKey = await client.keys(
    `getAllComments:${savedComment.owner.toString()}:*`,
  );
  if (allCommentsKey.length !== 0) {
    const clearCacheforAllComments = await client.del([...allCommentsKey]);
  }

  return res
    .status(200)
    .json(new apiResp(200, updatedComment[0], "Comment updated successfully"));
};

const deleteComment = async (req, res) => {
  const { commentId } = req.params;

  if (!commentId) {
    throw new apiError(400, "Comment Id is missing");
  }

  const checkCommentOwner = await Comment.findById(commentId);

  if (!checkCommentOwner) {
    throw new apiError(400, "No user found");
  }

  if (checkCommentOwner.owner.toString() !== req.user._id.toString()) {
    throw new apiError(401, "You are not authorised to delete the comment");
  }

  const deletedComment = await Comment.findByIdAndDelete(commentId);
  if (!deletedComment) {
    throw new apiError(500, "Internal server error");
  }

  const allCommentsKey = await client.keys(
    `getAllVideoComments:${checkCommentOwner.video.toString()}:*`,
  );
  if (allCommentsKey.length !== 0) {
    const clearCacheforAllVideos = await client.del([...allCommentsKey]);
  }

  return res
    .status(200)
    .json(new apiResp(200, {}, "Comment deleted successfully"));
};

const getVideoComments = async (req, res) => {
  const { videoId } = req.params;
  if (!videoId) {
    throw new apiError(400, "Video id is missinng");
  }

  let { page = 1, limit = 10 } = req.query;
  page = Number(page);
  limit = Number(limit);
  if (!(page && limit)) {
    throw new apiError(400, "Page number and limit is required");
  }
  const skip = (page - 1) * limit;

  const cachedComments = await client.get(
    `getAllVideoComments:${videoId}:${page}:${limit}`,
  );
  if (cachedComments) {
    return res
      .status(200)
      .json(
        new apiResp(
          200,
          JSON.parse(cachedComments),
          "All comments fetched successfully",
        ),
      );
  }

  const videoComments = await Comment.aggregate([
    {
      $match: {
        video: new mongoose.Types.ObjectId(videoId),
      },
    },
    {
      $skip: skip,
    },
    { $limit: limit },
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
      $project: {
        content: 1,
        owner: 1,
      },
    },
  ]);

  if (videoComments.length === 0) {
    throw new apiError(400, {}, "No Comments found for this video");
  }

  const saveToRedis = await client.set(
    `getAllVideoComments:${videoId}:${page}:${limit}`,
    JSON.stringify(videoComments),
    {
      EX: 3600,
    },
  );
  return res
    .status(200)
    .json(new apiResp(200, videoComments, "Commetns fetched successfully"));
};

export { addComment, updateComment, deleteComment, getVideoComments };
