import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import mongoose from "mongoose";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = createServer(app);
const io = new Server(server);

const messageSchema = new mongoose.Schema(
  {
    from: String,
    text: String,
    seen: { type: Boolean, default: false },
    timestamp: {
      type: Date,
      default: Date.now,
    },
    isRead: { type: Boolean, default: false },
  },
  { versionKey: false }
);

const Message = mongoose.model("Message", messageSchema);

app.use(express.static(path.resolve(__dirname, "public/public")));
// AI**************************************************************************************88

import { GoogleGenerativeAI } from "@google/generative-ai";
const genAI = new GoogleGenerativeAI("AIzaSyClXWoafgNAngk9JYZ6ofdGBsyM1gqmx-0");
const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" }); // أو "gemini-2.5-pro"

async function getAIReply(userMessage) {
  try {
    const result = await model.generateContent(userMessage);
    return result.response.text();
  } catch (err) {
    console.error("AI Error:", err);
    return "عذراً، حدث خطأ أثناء محاولة الرد.";
  }
}
// AI GEMNI***************************************************************************
let clientSocket = null;
let adminSocket = null;

io.on("connection", async (socket) => {
  console.log("New socket connected");

  socket.on("register", async (role) => {
    if (role === "client") {
      clientSocket = socket;
      console.log("Client connected");

      const messages = await Message.find().sort({ timestamp: 1 });
      socket.emit("chatHistory", messages);
      
    } else if (role === "admin") {
      adminSocket = socket;
      console.log("Admin connected");

      const messages = await Message.find().sort({ timestamp: 1 });
      socket.emit("chatHistory", messages);
    }
  });

socket.on("chatMessage", async (data) => {
  const newMsg = await Message.create({ from: data.from, text: data.text });

  if (data.from === "client") {
    if (adminSocket) {
      adminSocket.emit("chatMessage", newMsg);
      adminSocket.emit("notification", { from: "عميل", text: data.text });
    }

    // 🔹 جلب رد AI
    const aiReply = await getAIReply(data.text);
    const aiMsg = await Message.create({ from: "admin", text: aiReply });

    // 🔹 إرسال رد AI للعميل
    if (clientSocket) {
      clientSocket.emit("chatMessage", aiMsg);
      clientSocket.emit("notification", { from: "الدعم الفني (بوت)", text: aiReply });
    }

  } else if (data.from === "admin" && clientSocket) {
    clientSocket.emit("chatMessage", newMsg);
    clientSocket.emit("notification", { from: "الدعم الفني", text: data.text });
  }
});
-

  socket.on("typing", (from) => {
    const target = from === "client" ? adminSocket : clientSocket;
    if (target) target.emit("typing", from);
  });

  socket.on("typing", (data) => {
    const target = data.from === "admin" ? clientSocket : adminSocket;
    if (target) target.emit("typing", data);
  });

  socket.on("messageSeen", async (msgId) => {
    await Message.findByIdAndUpdate(msgId, { seen: true });
  });

  socket.on("disconnect", () => {
    if (socket === clientSocket) {
      clientSocket = null;
      console.log("Client disconnected");
    }
    if (socket === adminSocket) {
      adminSocket = null;
      console.log("Admin disconnected");
    }
  });
});

const connectDB = async () => {
  try {
    await mongoose.connect(
      "mongodb+srv://omarelhelaly520:abzaka6ko0uw6ajM@cluster0.p6lxez0.mongodb.net/chatApp?retryWrites=true&w=majority"
    );
    console.log("✅ MongoDB connected");
  } catch (error) {
    console.error("❌ MongoDB connection failed:", error.message);
  }
};

connectDB();

server.listen(3000, () => {
  console.log("🚀 Server running on http://localhost:3000");
});

