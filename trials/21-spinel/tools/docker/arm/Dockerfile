FROM spinel21:base
COPY sprun rbrun spcmp spmulti /usr/local/bin/
RUN mkdir -p /work && ln -s /opt/spinel/spinel /usr/local/bin/spinel && ln -s /opt/spinel/bin/spin /usr/local/bin/spin
WORKDIR /work
