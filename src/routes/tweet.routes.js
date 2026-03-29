import { Router } from "express";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import {
  addTweet,
  deleteTweet,
  getUserTweets,
  updateTweet,
} from "../controllers/tweet.controller.js";

const router = Router();

router.use(verifyJWT);

router.route("/add-tweet").post(addTweet);
router.route("/:tweetId").patch(updateTweet).delete(deleteTweet);
router.route("/get-all-tweets/:username").get(getUserTweets);

export default router;
