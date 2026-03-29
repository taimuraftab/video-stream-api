import mongoose from "mongoose";
import { Subscription } from "../models/subscription.model.js";
import { apiResp } from "../utils/apiResp.js";
import { apiError } from "../utils/apiError.js";
import { client } from "../utils/redisConnection.js";

const toggleSubscription = async (req, res) => {
  const { channelId } = req.params;

  if (!channelId) {
    throw new apiError(400, "Channle Id is missing");
  }

  const findDoc = await Subscription.findOne({
    $and: [{ channel: channelId }, { subscriber: req.user?._id }],
  });

  if (!findDoc) {
    const addSubscription = await Subscription.create({
      subscriber: req.user._id,
      channel: channelId,
    });

    if (!addSubscription) {
      throw new apiError(500, "Something went wrong while subscribing");
    }

    return res
      .status(200)
      .json(new apiResp(200, addSubscription, "Channel has been subscribed"));
  }

  const deletedDoc = await Subscription.deleteOne({
    $and: [{ channel: channelId }, { subscriber: req.user?._id }],
  });

  if (!deletedDoc) {
    throw new apiError(500, "Something went wrong while unsubscribing.");
  }

  return res
    .status(200)
    .json(new apiResp(200, {}, "Channel has been unsubscribed successfully"));
};

const getSubscribedChannels = async (req, res) => {
  const { channelId } = req.params;

  if (!channelId) {
    throw new apiError(400, "Couldnt find the channel");
  }

  const cachedSubscribers = await client.get(
    `getChannelSubscribers:${channelId}`,
  );
  if (cachedSubscribers) {
    return res
      .status(200)
      .json(
        new apiResp(
          200,
          JSON.parse(cachedSubscribers),
          "Subscribers fetched successfully",
        ),
      );
  }
  const subscribers = await Subscription.aggregate([
    {
      $match: {
        channel: new mongoose.Types.ObjectId(channelId),
      },
    },
    {
      $lookup: {
        from: "users",
        localField: "subscriber",
        foreignField: "_id",
        as: "subscribers",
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
      $group: {
        _id: null,
        subscribers: { $push: { $first: "$subscribers" } },
        subscriberCount: { $sum: 1 },
      },
    },
    {
      $project: {
        subscriberCount: 1,
        subscribers: 1,
      },
    },
  ]);

  if (subscribers.length === 0) {
    return res
      .status(200)
      .json(new apiResp(200, {}, "Channel has 0 subscribers"));
  }

  await client.set(
    `getChannelSubscribers:${channelId}`,
    JSON.stringify(subscribers),
    { EX: 3600 },
  );

  return res
    .status(200)
    .json(new apiResp(200, subscribers, "Subscribers fetched successfully"));
};

const getChannelSubscribers = async (req, res) => {
  const { subscriberId } = req.params;

  if (!subscriberId) {
    throw new apiError(400, "Couldnt find the channel");
  }

  const cachedChannels = await client.get(
    `getSubscribedChannels:${subscriberId}`,
  );
  if (cachedChannels) {
    return res
      .status(200)
      .json(
        new apiResp(
          200,
          JSON.parse(cachedChannels),
          "Subscribed channels fetched successfully",
        ),
      );
  }

  const subscribedChannels = await Subscription.aggregate([
    {
      $match: {
        subscriber: new mongoose.Types.ObjectId(subscriberId),
      },
    },
    {
      $lookup: {
        from: "users",
        localField: "channel",
        foreignField: "_id",
        as: "subscribedChannels",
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
      $group: {
        _id: null,
        likedChannels: { $push: { $first: "$subscribedChannels" } },
        subscribedCount: { $sum: 1 },
      },
    },
    {
      $project: {
        subscribedCount: 1,
        likedChannels: 1,
      },
    },
  ]);

  if (subscribedChannels.length === 0) {
    return res
      .status(200)
      .json(new apiResp(200, {}, "You havent subscribed any channel."));
  }

  await client.set(
    `getSubscribedChannels:${subscriberId}`,
    JSON.stringify(subscribedChannels),
    { EX: 3600 },
  );
  return res
    .status(200)
    .json(
      new apiResp(
        200,
        subscribedChannels,
        "Subscribed channels fetched successfully",
      ),
    );
};

export { toggleSubscription, getChannelSubscribers, getSubscribedChannels };
