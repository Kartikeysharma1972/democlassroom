# AI Tutor — Express API (serves built React client) + MongoDB (Atlas) + Groq.
FROM node:20-slim
WORKDIR /app
COPY . .
ARG VITE_PORTAL_URL=http://localhost:3000/
ENV VITE_PORTAL_URL=$VITE_PORTAL_URL
# "true" for a build that sits behind the LMS: students must arrive with an
# LMS token, and nobody is given the shared demo account.
ARG VITE_LMS_ONLY=false
ENV VITE_LMS_ONLY=$VITE_LMS_ONLY
RUN npm run install:all && npm run build
ENV PORT=5000 NODE_ENV=production
EXPOSE 5000
CMD ["npm", "start"]
