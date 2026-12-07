import { generateGeminiResponse } from "../Configs/gemini.js"
import User from "../Models/user.model.js"

const normalizeText = (value) =>
    String(value || "")
        .normalize("NFKC")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim()

const normalizePath = (value) => {
    try {
        return new URL(String(value || "/"), "https://shifra.local")
            .pathname
            .replace(/\/+$/, "") || "/"
    } catch {
        return String(value || "").trim()
    }
}

const includesPhrase = (text, phrase) =>
    (` ${text} `).includes(` ${normalizeText(phrase)} `)


export const getAssistantConfig = async (req, res) => {
    try {
        const { userId } = req.params

        const user = await User.findById(userId).select("-geminiApiKey")
        if (!user) {
            return res.status(404).json({ message: "failed to get user" })
        }

        return res.status(200).json({ message: "Assistant Config data ", user })

    } catch (error) {
        return res.status(500).json({ message: `Assistant Config failed ${error}` })
    }
}


export const askAssistant = async (req, res) => {
    try {
        const { message, userId } = req.body

        if (typeof message !== "string" || !message.trim() || !userId) {
            return res.status(400).json({ message: "Message and UserId are required" })
        }

        const user = await User.findById(userId)

        if (!user) {
            return res.status(404).json({ message: "User is not found" })
        }
        if (!user.geminiApiKey) {
            return res.status(400).json({ message: "gemini apikey is not added" })
        }

        if (user.plan === "free"
            && user.totalMessages >= user.requestLimit) {
            return res.status(400).json({ message: "Free limit reached" })
        }

        if (user.plan === "pro" && new Date(user.proExpiresAt) < new Date()) {
            user.plan === "free"

            await user.save()

            return res.status(400).json({ message: "Pro plan expired" })
        }

        if (user.enableNavigation) {
            const cleanMessage = normalizeText(message)
            const navigationPhrases = [
                "open",
                "go to",
                "take me",
                "navigate",
                "show me",
                "bring me",
                "visit",
                "switch to",
                "le chalo",
                "le jao",
                "dikhao",
                "dikha do",
                "kholo",
                "khol do",
                "page pe jao",
                "page par jao",
                "खोलो",
                "खोल दो",
                "दिखाओ",
                "दिखा दो",
                "ले चलो",
                "ले जाओ",
                "पर ले चलो",
                "पर जाओ",
                "जाना है",
            ]
            const wantsNavigation = navigationPhrases.some((phrase) =>
                includesPhrase(cleanMessage, phrase)
            )

            if (wantsNavigation) {
                const pages = Array.isArray(user.pages) ? user.pages : []
                const hindiRequest =
                    /[\u0900-\u097f]/u.test(message) ||
                    /\b(?:mujhe|le chalo|le jao|dikhao|kholo)\b/u.test(cleanMessage)

                if (!pages.length) {
                    return res.json({
                        success: true,
                        response: hindiRequest
                            ? "अभी कोई destination page set नहीं है। Builder के Navigation Pages में page name, path और keywords जोड़ें।"
                            : "No destination pages are configured yet. Add page names, paths, and keywords in the Builder.",
                    })
                }

                const messageWords = new Set(cleanMessage.split(" "))
                const stopWords = new Set([
                    "the", "and", "for", "page", "pages", "please",
                    "par", "pe", "mein", "का", "की", "के", "पर", "में",
                ])
                const candidates = pages.map((page) => {
                    const values = [
                        page.name,
                        page.path,
                        ...(Array.isArray(page.keywords) ? page.keywords : []),
                    ]
                    const aliases = values
                        .flatMap((value) => {
                            const normalized = normalizeText(value)
                            return normalized ? [normalized, ...normalized.split(" ")] : []
                        })
                        .filter(Boolean)

                    const score = aliases.reduce((best, alias) => {
                        if (includesPhrase(cleanMessage, alias)) {
                            return Math.max(best, 100 + alias.length)
                        }

                        if (
                            alias.length > 2 &&
                            !stopWords.has(alias) &&
                            messageWords.has(alias)
                        ) {
                            return Math.max(best, alias.length)
                        }

                        return best
                    }, 0)

                    return { page, score }
                })
                const matched = candidates
                    .filter(({ page, score }) => score > 0 && page.path)
                    .sort((a, b) => b.score - a.score)[0]

                if (!matched) {
                    const availablePages = pages
                        .map((page) => page.name)
                        .filter(Boolean)
                        .slice(0, 5)
                        .join(", ")

                    return res.json({
                        success: true,
                        response: hindiRequest
                            ? `यह page set नहीं मिला। Available pages: ${availablePages || "Builder में pages जोड़ें"}.`
                            : `I couldn't find that page. Available pages: ${availablePages || "add pages in the Builder"}.`,
                    })
                }

                const { page: matchedPage } = matched
                const destinationPath = normalizePath(matchedPage.path)

                if (normalizePath(req.body.currentPath) === destinationPath) {
                    return res.json({
                        success: true,
                        response: hindiRequest
                            ? `${matchedPage.name} page अभी खुला है।`
                            : `${matchedPage.name} is already open.`,
                    })
                }

                return res.json({
                    success: true,
                    action: "navigate",
                    path: matchedPage.path,
                    response: hindiRequest
                        ? `${matchedPage.name} page खोल रहा हूँ।`
                        : `Opening ${matchedPage.name}.`,
                })
            }
        }

        const configuredPages = (user.pages || [])
            .map((page) => `${page.name} (${page.path})`)
            .filter(Boolean)
            .join(", ")
        const prompt = `

You are ${user.assistantName || "Shifra"}, a helpful voice assistant for ${user.businessName || "this business"}.

Business type: ${user.businessType || "Not specified"}
Verified business information: ${user.businessDescription || "No business details have been provided."}
Configured website pages: ${configuredPages || "No pages configured."}
Conversation tone: ${user.tone || "friendly"}

Response guidelines:
- Reply in the same language as the user. Understand Hindi, Hinglish, and English.
- When replying in Hindi, use natural Hindi with familiar English terms where helpful.
- Sound warm, natural, and conversational, like a helpful person speaking.
- Answer the actual question clearly. Usually use 2-4 short sentences; give more detail when asked.
- For general questions, use reliable general knowledge. For business-specific facts, rely only on the verified information above.
- Never invent prices, policies, opening hours, or services. If business information is missing, say what is unknown and ask one useful follow-up.
- Use plain spoken language; avoid markdown, tables, filler, and repetitive greetings.

User's question:
${message}
`;

     const aiResponse = await generateGeminiResponse({prompt ,apikey: user.geminiApiKey , user })

    if(user.plan === "free"){
        user.totalMessages += 1

     await user.save()

    }
    return  res.json({
                success: true,
                aiResponse
            });

    } catch (error) {

        console.log(error)

        return  res.status(500).json({
                success: false,
                message:
                    "Assistant AI Error",
            });

    }
}


