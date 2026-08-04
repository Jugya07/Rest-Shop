function response(msg, status) {
  return {
    status,
    msg,
  };
}

function success(msg, status = 200) {
  return response(msg, status);
}

function error(msg = "Internal Server Error", status = 500) {
  return response(msg, status);
}

// Send a response body built by success()/error() with a matching HTTP status,
// so the HTTP status line always agrees with the `status` field in the body.
function send(res, payload) {
  return res
    .status(payload && payload.status ? payload.status : 200)
    .json(payload);
}

module.exports = { response, success, error, send };
