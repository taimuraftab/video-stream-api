# VideoStreamAPI

A complex, production-ready backend for a YouTube-like video hosting platform. Built with Node.js, Express, MongoDB, and Redis covering all core features like authentication, video upload, likes, comments, subscriptions, playlists, and more. Follows industry-standard practices including JWT, bcrypt, access tokens, and refresh tokens.

## Tech Stack

* **Node.js** - Runtime
* **Express.js** - Web framework
* **MongoDB** - Database
* **Mongoose** - ODM
* **Redis** - Caching
* **Cloudinary** - File storage (videos & images)
* **JWT** - Authentication

## Features

* User authentication (register, login, logout, token refresh)
* Video upload, update, delete, and streaming
* Comments with full CRUD
* Likes on videos, comments, and tweets
* Playlists management
* Subscriptions system
* Channel stats and dashboard
* Redis caching for performance optimisation
* Paginated responses

## Project Structure

```
src/
├── controllers/       # Route handlers
├── dB/                # Database connection
├── middlewares/       # Auth & multer middlewares
├── models/            # Mongoose models
├── routes/            # Express routers
└── utils/             # Helper utilities
```

## Getting Started

### Prerequisites

* Node.js
* MongoDB
* Redis instance (Upstash / Redis Cloud)
* Cloudinary account

### Installation

```bash
git clone https://github.com/taimuraftab/video-stream-api.git
cd VideoStreamAPI
npm install
```

### Run

```bash
npm run dev
```
