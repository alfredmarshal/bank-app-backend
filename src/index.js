import "dotenv/config";
import connectDB from "./config/database.js";
import app from "./app.js";


const PORT = process.env.PORT || 8000;

const startServer = async () => {
    try {
        await connectDB();
        app.listen(PORT, () =>{
    console.log(`server is runing on port: ${PORT}`)
    });


    } catch(err) {
        console.error("Failed to start server:", err);
        process.exit(1);
    }

};
startServer();




