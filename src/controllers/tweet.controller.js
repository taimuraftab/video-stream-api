import { Tweet } from "../models/tweet.model.js";
import { User } from "../models/user.model.js";
import { apiResp } from "../utils/apiResp.js";
import { apiError } from "../utils/apiError.js";
import { client } from "../utils/redisConnection.js";

const addTweet = async (req, res) => {
  const { tweetContent } = req.body;
  if (!tweetContent) {
    throw new apiError(400, "Tweet is required");
  }

  const tweet = await Tweet.create({
    content: tweetContent,
    owner: req.user?._id,
  });
  if (!tweet) {
    throw new apiError(500, "Something went wrong while saving tweet");
  }
  return res
    .status(200)
    .json(new apiResp(200, tweet, "Tweet added successfully"));
};

const updateTweet = async (req, res) => {
  const { tweetId } = req.params;
  const { newTweetContent } = req.body;

  if (!tweetId) {
    throw new apiError(400, "Tweet Id is missing.");
  }

  if (!newTweetContent) {
    throw new apiError(400, "Content is required.");
  }

  const savedTweet = await Tweet.findById(tweetId);

  if (!savedTweet) {
    throw new apiError(400, "No tweet found from this user");
  }
  if (savedTweet.owner.toString() !== req.user._id.toString()) {
    throw new apiError(401, "You are not allowed to updated tweet");
  }

  const newTweet = await Tweet.findByIdAndUpdate(
    tweetId,
    {
      $set: {
        content: newTweetContent,
      },
    },
    {
      new: true,
    },
  );

  if (!newTweet) {
    throw new apiError(500, "Something went wrong while updating tweet");
  }

  const allTweetsKey = await client.keys(
    `getAllTweets:${savedTweet.owner._id}`,
  );

  if (allTweetsKey.length !== 0) {
    const clearCacheforAllComments = await client.del([...allTweetsKey]);
  }

  return res
    .status(200)
    .json(new apiResp(200, newTweet, "Tweet updated successfully."));
};

const deleteTweet = async (req, res) => {
  const { tweetId } = req.params;
  if (!tweetId) {
    throw new apiError(400, "Tweet doesnt exits");
  }

  const checkOwner = await Tweet.findById(tweetId);

  if (!checkOwner) {
    throw new apiError(400, "No user found for this tweet");
  }

  if (checkOwner.owner.toString() !== req.user._id.toString()) {
    throw new apiError(401, "You are not authorised to delete the tweet");
  }

  const removedTweet = await Tweet.findByIdAndDelete(tweetId);
  if (!removedTweet) {
    throw new apiError(500, "Internal Server Error");
  }

  const allTweetsKey = await client.keys(`getAllTweets:${checkOwner._id}`);
  if (allTweetsKey.length !== 0) {
    const clearCacheforAllVideos = await client.del([...allTweetsKey]);
  }
  return res
    .status(200)
    .json(new apiResp(200, {}, "Tweet deleted successfully"));
};

const getUserTweets = async (req, res) => {
  const { username } = req.params;
  if (!username) {
    throw new apiError(400, "User doesnt exist");
  }

  const user = await User.findOne({ username: username });
  if (!user) {
    throw new apiError(400, "User doesnt exits");
  }

  const cachedTweets = await client.get(`getAllTweets:${user._id}`);
  if (cachedTweets) {
    return res
      .status(200)
      .json(
        new apiResp(
          200,
          JSON.parse(cachedTweets),
          "All tweets fetched successfully",
        ),
      );
  }

  const userTweets = await Tweet.aggregate([
    {
      $match: {
        owner: new mongoose.Types.ObjectId(user._id),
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
              username: 1,
              fullName: 1,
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

  if (userTweets.length === 0) {
    throw new apiError(400, "Tweets dont exist");
  }

  const saveToRedis = await client.set(
    `getAllTweets:${user._id}`,
    JSON.stringify(userTweets),
    {
      EX: 3600,
    },
  );
  return res
    .status(200)
    .json(new apiResp(200, userTweets, "Tweets fetched successfully"));
};

export { addTweet, updateTweet, deleteTweet, getUserTweets };
