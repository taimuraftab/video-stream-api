import mongoose from "mongoose";
import { apiResp } from "../utils/apiResp.js";
import { apiError } from "../utils/apiError.js";
import { User } from "../models/user.model.js";
import { uploadToCloudinary } from "../utils/cloudinary.js";
import jwt from "jsonwebtoken";
import { client } from "../utils/redisConnection.js";

const registerUser = async (req, res) => {
  const { username, email, password, fullName } = req.body;

  if ([username, email, password, fullName].some((item) => item === "")) {
    throw new apiError(400, "All fields required");
  }

  const userExisted = await User.findOne({
    $or: [{ username: username }, { email: email }],
  });
  if (userExisted) {
    throw new apiError(400, "username or email already exist.");
  }

  const avatarPath = req.files?.avatar[0]?.path;
  //   console.log(avatarPath);

  let covImgPath;
  if (
    req.files &&
    Array.isArray(req.files.coverImage) &&
    req.files.coverImage.length > 0
  ) {
    covImgPath = req.files.coverImage[0].path;
  }

  if (!avatarPath) {
    throw new apiError(400, "Avatar file is required");
  }
  const avatarLink = await uploadToCloudinary(avatarPath);
  console.log(avatarLink);
  const covImgLink = await uploadToCloudinary(covImgPath);

  if (!avatarLink) {
    throw new apiError(500, "Something went wrong while uploading avatar");
  }

  if (!covImgLink) {
    throw new apiError(500, "Something went wrong while uploading cover image");
  }

  const user = await User.create({
    username: username.toLowerCase(),
    password: password,
    email: email,
    fullName: fullName,
    avatar: avatarLink?.url,
    coverImage: covImgLink?.url || "",
  });

  const userData = await User.findById(user._id).select(
    "-password -refreshToken",
  );

  if (!userData) {
    throw new apiError("Something went wrong while signup");
  }

  return res
    .status(200)
    .json(new apiResp(200, userData, "User registered successfully"));
};

const loginUser = async (req, res) => {
  const { username, password } = req.body;
  console.log(username, password);

  if (!(username && password)) {
    throw new apiError(400, "All fields are required");
  }

  const user = await User.findOne({ username: username });
  if (!user) {
    throw new apiError(400, "User doesnt exist");
  }

  const isPasswordCorrect = await user.isPasswordCorrect(password);
  if (!isPasswordCorrect) {
    throw new apiError(400, "Username or password is invalid");
  }

  const accToken = await user.generateAccessToken();
  const refToken = await user.generateRefreshToken();

  user.refreshToken = refToken;
  await user.save({ validateBeforeSave: false });

  const loggedInUser = await User.findById(user._id).select(
    "-password -refreshToken",
  );
  const options = {
    httpOnly: true,
    secure: true,
  };

  return res
    .status(200)
    .cookie("accessToken", accToken, options)
    .cookie("refreshToken", refToken, options)
    .json(new apiResp(200, loggedInUser, "User logged in"));
};

const logoutUser = async (req, res) => {
  await User.findByIdAndUpdate(
    req.user._id,
    {
      $set: {
        refreshToken: undefined,
      },
    },
    {
      new: true,
    },
  );
  const options = {
    httpOnly: true,
    secure: true,
  };
  return res
    .status(200)
    .clearCookie("accessToken", options)
    .clearCookie("refreshToken", options)
    .json(new apiResp(200, {}, "User logged out successfully"));
};

const changeCurrentPassword = async (req, res) => {
  const { oldPassword, newPassword } = req.body;

  const user = await User.findById(req.user?._id);
  console.log(user.password);
  console.log(oldPassword);
  if (!user) {
    throw new apiError(500, "User not found");
  }

  const isOldPasswordCorrect = await user.isPasswordCorrect(
    oldPassword,
    user.password,
  );
  if (!isOldPasswordCorrect) {
    throw new apiError(401, "Old password is wrong");
  }

  user.password = newPassword;
  user.save({ validateBeforeSave: false });

  return res
    .status(200)
    .json(new apiResp(200, {}, "Password changed successfully"));
};

const refreshAccessToken = async (req, res) => {
  const incomingRefToken = req.cookies?.refreshToken || req.body?.refreshToken;
  if (!incomingRefToken) {
    throw new apiError(401, "Refresh Token is missing");
  }

  const decodedRefToken = jwt.verify(
    incomingRefToken,
    process.env.REFRESH_TOKEN_SECRET,
  );
  if (!decodedRefToken) {
    throw new apiError(401, "Invalid Refresh Token");
  }

  const user = await User.findById(decodedRefToken?._id);
  if (!user) {
    throw new apiError(401, "Unauthorized request");
  }

  if (incomingRefToken !== user?.refreshToken) {
    throw new apiError(401, "Token mismatched");
  }

  const newAccessToken = await user.generateAccessToken();
  const newRefToken = await user.generateRefreshToken();
  user.refreshToken = newRefToken;
  await user.save({ validateBeforeSave: false });

  const options = {
    httpOnly: true,
    secure: true,
  };

  return res
    .status(200)
    .cookie("accessToken", newAccessToken, options)
    .cookie("refreshToken", newRefToken, options)
    .json(new apiResp(200, {}, "Access token refreshed successfully"));
};

const getCurrentUser = async (req, res) => {
  const cachedUser = await client.get(`getCurrentUser:${req.user._id}`);
  if (cachedUser) {
    return res
      .status(200)
      .json(
        new apiResp(200, JSON.parse(cachedUser), "User fetched successfully"),
      );
  }

  const user = await User.findById(req.user?._id).select(
    "-password -refreshToken",
  );

  if (!user) {
    throw new apiError(401, "User doesnt exist");
  }

  await client.set(`getCurrentUser:${req.user._id}`, JSON.stringify(user), {
    EX: 3600,
  });
  return res
    .status(200)
    .json(new apiResp(200, user, "User fetched successfully"));
};

const updateAccountDetails = async (req, res) => {
  const { username, email, fullName } = req.body;

  if (!(username && email && fullName)) {
    throw new apiError(400, "All fields are required");
  }

  const user = await User.findByIdAndUpdate(
    req.user?._id,
    {
      $set: {
        username: username,
        email: email,
        fullName: fullName,
      },
    },
    { new: true },
  ).select("-password -refreshToken");

  return res
    .status(200)
    .json(new apiResp(200, user, "Account details updated"));
};

const changeAvatar = async (req, res) => {
  const newAvatarPath = req.file?.path;

  if (!newAvatarPath) {
    throw new apiError(401, "Avatar image is required");
  }

  const newAvatarLink = await uploadToCloudinary(newAvatarPath);
  // console.log(newAvatarLink);
  if (!newAvatarLink) {
    throw new apiError(500, "Internal server error");
  }

  await User.findByIdAndUpdate(
    req.user._id,
    {
      $set: {
        avatar: newAvatarLink?.url,
      },
    },
    {
      new: true,
    },
  );

  return res
    .status(200)
    .json(new apiResp(200, {}, "Avatar updated successfully"));
};

const changeCoverImage = async (req, res) => {
  const newCoverImageLink = req.file?.path;

  if (!newCoverImageLink) {
    throw new apiError(400, "You didnt provide any image");
  }

  const newCoverImage = await uploadToCloudinary(newCoverImageLink);
  console.log(newCoverImage);
  if (!newCoverImage) {
    throw new apiError(500, "Internal server error");
  }

  await User.findByIdAndUpdate(
    req.user._id,
    {
      $set: {
        coverImage: newCoverImage.url,
      },
    },
    {
      new: true,
    },
  );

  return res
    .status(200)
    .json(new apiResp(200, {}, "Cover image updated successfully"));
};

const getUserChannelProfile = async (req, res) => {
  // console.log(req.params);
  const { username } = req.params;

  if (!username?.trim()) {
    throw new apiError(400, "Username doesnt exist");
  }

  const cachedChannel = await client.get(`getUserChannelProfile:${username}`);
  if (cachedChannel) {
    return res
      .status(200)
      .json(
        new apiResp(
          200,
          JSON.parse(cachedChannel),
          "Channel info fetched successfully",
        ),
      );
  }

  const channelInfo = await User.aggregate([
    {
      $match: {
        username: username?.toLowerCase(),
      },
    },
    {
      $lookup: {
        from: "subscriptions",
        localField: "_id",
        foreignField: "channel",
        as: "people_who_liked_my_channel_subscribers",
      },
    },
    {
      $lookup: {
        from: "subscriptions",
        localField: "_id",
        foreignField: "subscriber",
        as: "channels_i_liked_subscribed",
      },
    },
    {
      $addFields: {
        subscribersCount: {
          $size: "$people_who_liked_my_channel_subscribers",
        },
        subscribedCount: {
          $size: "$channels_i_liked_subscribed",
        },
        isSubscribed: {
          $cond: {
            if: {
              $in: [
                req.user?._id,
                "$people_who_liked_my_channel_subscribers.subscriber",
              ],
            },
            then: true,
            else: false,
          },
        },
      },
    },
    {
      $project: {
        username: 1,
        email: 1,
        fullName: 1,
        avatar: 1,
        coverImage: 1,
        subscribersCount: 1,
        subscribedCount: 1,
        isSubscribed: 1,
      },
    },
  ]);

  if (channelInfo.length === 0) {
    throw new apiError(400, {}, "User info doesnt exist");
  }
  await client.set(
    `getUserChannelProfile:${username}`,
    JSON.stringify(channelInfo[0]),
    { EX: 3600 },
  );
  return res
    .status(200)
    .json(
      new apiResp(200, channelInfo[0], "Channel info fetched successfully"),
    );
};
const getWatchHistory = async (req, res) => {
  const cachedHistory = await client.get(`getWatchHistory:${req.user._id}`);
  if (cachedHistory) {
    return res
      .status(200)
      .json(
        new apiResp(
          200,
          JSON.parse(cachedHistory),
          "Watch history fetch successfully",
        ),
      );
  }
  const user = await User.aggregate([
    {
      $match: {
        _id: new mongoose.Types.ObjectId(req.user._id),
      },
    },
    {
      $lookup: {
        from: "videos",
        localField: "watchHistory",
        foreignField: "_id",
        as: "watchHistory",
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
        ],
      },
    },
  ]);
  if (user.length === 0) {
    throw new apiError(400, {}, "You havent seen any video yet.");
  }
  await client.set(
    `getWatchHistory:${req.user._id}`,
    JSON.stringify(user[0].watchHistory),
    { EX: 3600 },
  );

  return res
    .status(200)
    .json(
      new apiResp(
        200,
        user[0].watchHistory,
        "Watch history fetch successfully",
      ),
    );
};

export {
  registerUser,
  loginUser,
  logoutUser,
  changeCurrentPassword,
  refreshAccessToken,
  getCurrentUser,
  updateAccountDetails,
  changeAvatar,
  changeCoverImage,
  getWatchHistory,
  getUserChannelProfile,
};
