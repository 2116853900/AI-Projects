exports.default = async function(context) {
  console.log('After pack hook running...')
  console.log('App out dir:', context.appOutDir)
  console.log('Pack successful!')
  return true
}
