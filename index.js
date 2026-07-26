// Vercel entrypoint
module.exports = (req, res) => {
  res.status(200).json({ message: 'WearAI API is running' });
};