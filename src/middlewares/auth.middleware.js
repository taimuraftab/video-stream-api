import { User } from "../models/user.model.js";
import { apiError } from "../utils/apiError.js";
import jwt from "jsonwebtoken";

export const verifyJWT = async (req, _, next) => {
  const accToken =
    req.cookies?.accessToken ||
    req.header("Authorization")?.replace("Bearer", "");

  if (!accToken) {
    throw new apiError(401, "Unauthorised Request");
  }

  const decodedToken = jwt.verify(accToken, process.env.ACCESS_TOKEN_SECRET);
  if (!decodedToken) {
    throw new apiError(401, "Token invalid or expired");
  }

  const user = await User.findById(decodedToken?._id).select(
    "-password -refreshToken",
  );

  if (!user) {
    throw new apiError(401, "Invalid Access Token");
  }

  req.user = user;
  next();
};
