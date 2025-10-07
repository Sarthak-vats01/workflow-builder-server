import mongoose from "mongoose";
import Question from "../model/Question.js";

// Connect to MongoDB
mongoose.connect("mongodb://localhost:27017/chatbot-flow-builder");

const createDexkorFlow = async () => {
  try {
    // Clear existing questions
    await Question.deleteMany({});

    // 1. Welcome Message (Auto-display)
    const welcomeMessage = new Question({
      text: "Hi there! Welcome to Dexkor 👋",
      type: "message",
      nodeType: "message",
      position: { x: 200, y: 100 },
      isFirst: true,
      messageSettings: {
        autoAdvance: true,
        delay: 2000,
        showTypingIndicator: true,
      },
    });

    // 2. Greeting Collection
    const greetingInput = new Question({
      text: "What would you like to know about our services?",
      type: "text",
      nodeType: "text-input",
      position: { x: 500, y: 100 },
      dataCollection: {
        isRequired: false,
        dataType: "text",
        placeholder: "Tell us how we can help...",
        validation: {
          maxLength: 200,
        },
      },
    });

    // 3. Email Collection
    const emailCollection = new Question({
      text: "Please enter your email address so we can follow up with you:",
      type: "data_collection",
      nodeType: "data-collection",
      position: { x: 800, y: 100 },
      dataCollection: {
        isRequired: true,
        dataType: "email",
        placeholder: "your.email@company.com",
        validation: {
          errorMessage: "Please enter a valid email address",
        },
        autoAdvance: true,
      },
    });

    // 4. Choice Node - Talk to Agent or Pricing
    const mainChoice = new Question({
      text: "How would you like to proceed?",
      type: "choice",
      nodeType: "multiple-choice",
      position: { x: 1100, y: 100 },
      options: [
        {
          label: "Talk to an Agent",
          actionType: "next_question",
          buttonStyle: {
            variant: "primary",
            size: "medium",
          },
        },
        {
          label: "View Our Pricing",
          actionType: "external_link",
          actionValue: "https://dexkor.com/pricing",
          buttonStyle: {
            variant: "link",
            size: "medium",
          },
        },
      ],
    });

    // 5. Agent Contact Method
    const contactMethod = new Question({
      text: "How would you prefer to be contacted?",
      type: "choice",
      nodeType: "multiple-choice",
      position: { x: 1400, y: 100 },
      options: [
        {
          label: "Phone Call",
          actionType: "next_question",
          buttonStyle: {
            variant: "success",
            size: "medium",
          },
        },
        {
          label: "Text Message",
          actionType: "end_conversation",
          buttonStyle: {
            variant: "secondary",
            size: "medium",
          },
        },
      ],
    });

    // 6. Phone Number Collection
    const phoneCollection = new Question({
      text: "Please provide your phone number for our agent to call you:",
      type: "data_collection",
      nodeType: "data-collection",
      position: { x: 1700, y: 100 },
      dataCollection: {
        isRequired: true,
        dataType: "phone",
        placeholder: "+1 (555) 123-4567",
        validation: {
          errorMessage: "Please enter a valid phone number",
        },
      },
    });

    // 7. Final Confirmation
    const finalMessage = new Question({
      text: "Perfect! An agent will call you within the next hour. Thank you for choosing Dexkor! 🎉",
      type: "end",
      nodeType: "end",
      position: { x: 2000, y: 100 },
    });

    // Save all questions
    const savedQuestions = await Promise.all([
      welcomeMessage.save(),
      greetingInput.save(),
      emailCollection.save(),
      mainChoice.save(),
      contactMethod.save(),
      phoneCollection.save(),
      finalMessage.save(),
    ]);

    // Update relationships
    welcomeMessage.nextQuestionId = savedQuestions[1]._id;
    greetingInput.nextQuestionId = savedQuestions[2]._id;
    emailCollection.nextQuestionId = savedQuestions[3]._id;

    mainChoice.options[0].nextQuestionId = savedQuestions[4]._id; // Talk to Agent

    contactMethod.options[0].nextQuestionId = savedQuestions[5]._id; // Phone Call

    phoneCollection.nextQuestionId = savedQuestions[6]._id;

    // Save updated relationships
    await Promise.all([
      welcomeMessage.save(),
      greetingInput.save(),
      emailCollection.save(),
      mainChoice.save(),
      contactMethod.save(),
      phoneCollection.save(),
    ]);

    console.log("✅ Dexkor flow created successfully!");
    console.log("Flow includes:");
    console.log("1. Welcome message (auto-advance)");
    console.log("2. Greeting collection");
    console.log("3. Email validation");
    console.log("4. Choice: Agent vs Pricing (external link)");
    console.log("5. Contact method selection");
    console.log("6. Phone number collection");
    console.log("7. Final confirmation");
  } catch (error) {
    console.error("Error creating flow:", error);
  } finally {
    mongoose.disconnect();
  }
};

createDexkorFlow();
