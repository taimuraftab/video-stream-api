import mongoose from "mongoose";
import { Playlist } from "../models/playlist.model.js";
import { apiError } from "../utils/apiError.js";
import { apiResp } from "../utils/apiResp.js";
import { isValidObjectId } from "../utils/obj_validation.js";
import { client } from "../utils/redisConnection.js";

const createPlaylist = async (req, res) => {
  const { name, description } = req.body;

  if (!(name && description)) {
    throw new apiError(400, "Name or description is missing");
  }

  const playlist = await Playlist.create({
    name: name,
    description: description,
    owner: new mongoose.Types.ObjectId(req.user?._id),
  });

  if (!playlist) {
    throw new apiError(500, "Couldnt create playlist this time");
  }

  return res
    .status(200)
    .json(new apiResp(201, playlist, "Playlist created successfully."));
};

const deletePlaylist = async (req, res) => {
  const { playlistId } = req.params;

  if (!playlistId) {
    throw new apiError(400, "Playlist Id is required");
  }

  const checkingId = isValidObjectId(playlistId);
  if (!checkingId) {
    throw new apiError(400, "Invalid playlist id.");
  }

  const playlist = await Playlist.findById(playlistId);
  if (!playlist) {
    throw new apiError(400, "Couldnt find the playlist");
  }

  if (playlist.owner.toString() !== req.user?._id.toString()) {
    throw new apiError(400, "Not authorised to delete the playlist.");
  }

  const deltPlaylist = await playlist.deleteOne();

  if (deltPlaylist.deletedCount === 0) {
    throw new apiError(500, "Something went wrong while deleting playlist.");
  }
  await client.del(`getPlaylist:${playlistId}`);

  const allPlaylistsKey = await client.keys(
    `getAllPlaylists:${playlist.owner.toString()}:*`,
  );
  if (allPlaylistsKey.length !== 0) {
    await client.del([...allPlaylistsKey]);
  }
  return res
    .status(200)
    .json(new apiResp(200, {}, "Playlist deleted successfully."));
};

const updatePlaylist = async (req, res) => {
  const { playlistId } = req.params;
  const { name, description } = req.body;

  if (!playlistId) {
    throw new apiError(400, "Playlist id is required");
  }

  const checkingId = isValidObjectId(playlistId);
  if (!checkingId) {
    throw new apiError(400, "Invalid playlist id.");
  }

  if (!(name && description)) {
    throw new apiError(400, "Name or description is missing");
  }

  const playlist = await Playlist.findById(playlistId);
  if (!playlist) {
    throw new apiError(400, "Could not find the playlist.");
  }

  if (playlist.owner.toString() !== req.user?._id.toString()) {
    throw new apiError(400, "Not authroised to update the playlist");
  }

  const updatedPlaylist = await Playlist.findByIdAndUpdate(
    {
      name: name,
      description: description,
    },
    {
      new: true,
    },
  );

  if (!updatedPlaylist) {
    throw new apiError(500, "Something went wrong while updating playlist.");
  }

  await client.del(`getPlaylist:${playlistId}`);

  const allPlaylistsKey = await client.keys(
    `getAllPlaylists:${playlist.owner.toString()}:*`,
  );
  if (allPlaylistsKey.length !== 0) {
    await client.del([...allPlaylistsKey]);
  }

  return res
    .status(200)
    .json(new apiResp(200, updatedPlaylist, "Playlist updated successfully."));
};

const addVideoToPlaylist = async (req, res) => {
  const { playlistId, videoId } = req.params;

  if (!(playlistId && videoId)) {
    throw new apiError(400, "Playlist or Video id is missing");
  }

  const checkingPlaylistId = isValidObjectId(playlistId);
  const checkingVideoId = isValidObjectId(videoId);

  if (!checkingPlaylistId) {
    throw new apiError(400, "Invalid Playlist Id");
  }
  if (!checkingVideoId) {
    throw new apiError(400, "Invalid Video Id");
  }

  const playlist = await Playlist.findById(playlistId);
  if (!playlist) {
    throw new apiError(400, "Couldnt find the playlist");
  }

  if (playlist.owner.toString() !== req.user?._id.toString()) {
    throw new apiError("Not allowed to add video/s");
  }

  const newAddedVideo = await Playlist.findByIdAndUpdate(
    playlistId,
    {
      $addToSet: { videos: videoId },
    },
    {
      new: true,
    },
  );

  if (!newAddedVideo) {
    throw new apiError(500, "Couldnt add the video to playlist");
  }

  await client.del(`getPlaylist:${playlistId}`);

  const allPlaylistsKey = await client.keys(
    `getAllPlaylists:${playlist.owner.toString()}:*`,
  );
  if (allPlaylistsKey.length !== 0) {
    await client.del([...allPlaylistsKey]);
  }

  return res
    .status(200)
    .json(new apiResp(200, newAddedVideo, "Video added successfully"));
};

const removeVideoFromPlaylist = async (req, res) => {
  const { playlistId, videoId } = req.params;

  if (!(playlistId && videoId)) {
    throw new apiError(400, "Playlist or Video id is missing");
  }

  const checkingPlaylistId = isValidObjectId(playlistId);
  const checkingVideoId = isValidObjectId(videoId);

  if (!checkingPlaylistId) {
    throw new apiError(400, "Invalid Playlist Id");
  }
  if (!checkingVideoId) {
    throw new apiError(400, "Invalid Video Id");
  }

  const playlist = await Playlist.findById(playlistId);
  if (!playlist) {
    throw new apiError(400, "Couldnt find the playlist");
  }

  if (playlist.owner.toString() !== req.user?._id.toString()) {
    throw new apiError("Not allowed to add video/s");
  }

  const deletedVideo = await Playlist.findByIdAndUpdate(
    playlistId,
    {
      $pull: { videos: { $in: [videoId] } },
    },
    {
      new: true,
    },
  );

  if (!deletedVideo) {
    throw new apiError("Something went wrong, couldnt delete the video");
  }

  await client.del(`getPlaylist:${playlistId}`);

  const allPlaylistsKey = await client.keys(
    `getAllPlaylists:${playlist.owner.toString()}:*`,
  );
  if (allPlaylistsKey.length !== 0) {
    await client.del([...allPlaylistsKey]);
  }
  return res
    .status(200)
    .json(new apiResp(200, deletedVideo, "Video deleted successfully"));
};

const getUserPlaylists = async (req, res) => {
  const { userId } = req.params;

  if (!userId) {
    throw new apiError(400, "User id is missing");
  }
  const checkingId = isValidObjectId(userId);
  if (!checkingId) {
    throw new apiError(400, "Invalid user Id");
  }

  const cachedPlaylists = await client.get(`getAllPlaylists:${userId}`);
  if (cachedPlaylists) {
    return res
      .status(200)
      .json(
        new apiResp(
          200,
          JSON.parse(cachedPlaylists),
          "Playlists fetched successfully",
        ),
      );
  }

  const playlists = await Playlist.aggregate([
    {
      $match: {
        owner: new mongoose.Types.ObjectId(userId),
      },
    },
    {
      $lookup: {
        from: "videos",
        localField: "videos",
        foreignField: "_id",
        as: "playlist_videos",
        pipeline: [
          {
            $project: {
              videoFile: 1,
              thumbnail: 1,
              title: 1,
            },
          },
        ],
      },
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
              fullName: 1,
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
        owner: 1,
        name: 1,
        videos: 1,
      },
    },
  ]);

  if (playlists.length === 0) {
    return res.status(200).json(new apiResp(200, {}, "No playlist found"));
  }

  await client.set(`getAllPlaylists:${userId}`, JSON.stringify(playlists), {
    EX: 3600,
  });
  return res
    .status(200)
    .json(new apiResp(200, playlists, "Playlists fetched successfully"));
};

const getPlaylistById = async (req, res) => {
  const { playlistId } = req.params;

  if (!playlistId) {
    throw new apiError(400, "Playlist id is missing");
  }

  const checkingId = isValidObjectId(playlistId);
  if (!checkingId) {
    throw new apiError(400, "Invalid playlis id.");
  }

  const cachedPlaylist = await client.get(`getPlaylist:${playlistId}`);
  if (cachedPlaylist) {
    return res
      .status(200)
      .json(
        new apiResp(
          200,
          JSON.parse(cachedPlaylist),
          "Playlists fetched successfully",
        ),
      );
  }
  const getPlaylist = await Playlist.aggregate([
    {
      $match: {
        _id: new mongoose.Types.ObjectId(playlistId),
      },
    },
    {
      $lookup: {
        from: "videos",
        localField: "videos",
        foreignField: "_id",
        as: "playlist_videos",
        pipeline: [
          {
            $project: {
              videoFile: 1,
              thumbnail: 1,
              title: 1,
            },
          },
        ],
      },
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
              fullName: 1,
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
        owner: 1,
        name: 1,
        videos: 1,
      },
    },
  ]);

  if (getPlaylist.length === 0) {
    return res.status(200).json(new apiResp(200, {}, "No playlist found"));
  }

  await client.set(`getPlaylist:${playlistId}`, JSON.stringify(getPlaylist), {
    EX: 3600,
  });
  return res
    .status(200)
    .json(new apiResp(200, getPlaylist, "Playlists fetched successfully"));
};

export {
  createPlaylist,
  deletePlaylist,
  updatePlaylist,
  addVideoToPlaylist,
  removeVideoFromPlaylist,
  getUserPlaylists,
  getPlaylistById,
};
