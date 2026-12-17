FROM ruby:4.0
COPY . /opt/spinel
WORKDIR /opt/spinel
RUN make deps && make -j8 > /opt/build.log 2>&1 || (tail -50 /opt/build.log; exit 1)
